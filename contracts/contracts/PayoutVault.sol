// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IRoleManager} from "./IRoleManager.sol";
import {IClaimRegistry} from "./IClaimRegistry.sol";

/// @title PayoutVault
/// @notice Holds insurer-prefunded assets and pays approved claims permissionlessly.
contract PayoutVault is ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    IRoleManager public immutable roleManager;
    IClaimRegistry public immutable claimRegistry;
    IERC20 public immutable asset;

    mapping(address => uint256) public insurerBalances;
    uint256 public totalInsurerBalance;
    mapping(uint256 => bool) public settled;

    event FundsDeposited(address indexed insurer, uint256 amount);
    event FundsWithdrawn(address indexed insurer, address indexed to, uint256 amount);
    event ClaimSettled(
        uint256 indexed claimId,
        address indexed insurer,
        address indexed claimant,
        uint256 amount
    );

    error ZeroRoleManager();
    error ZeroClaimRegistry();
    error ZeroAsset();
    error CallerNotInsurer();
    error CallerNotAdmin();
    error ZeroAmount();
    error ZeroRecipient();
    error InsufficientInsurerBalance(uint256 available, uint256 requested);
    error ClaimNotSettled(uint256 claimId);
    error ClaimNotApproved(uint256 claimId);
    error InsufficientVaultLiquidity(uint256 available, uint256 required);
    error UnsupportedToken(uint256 expected, uint256 received);

    constructor(address roleManagerAddress, address claimRegistryAddress, address assetAddress) {
        if (roleManagerAddress == address(0)) revert ZeroRoleManager();
        if (claimRegistryAddress == address(0)) revert ZeroClaimRegistry();
        if (assetAddress == address(0)) revert ZeroAsset();
        roleManager = IRoleManager(roleManagerAddress);
        claimRegistry = IClaimRegistry(claimRegistryAddress);
        asset = IERC20(assetAddress);
    }

    function pause() external {
        if (!roleManager.isAdmin(msg.sender)) revert CallerNotAdmin();
        _pause();
    }

    function unpause() external {
        if (!roleManager.isAdmin(msg.sender)) revert CallerNotAdmin();
        _unpause();
    }

    function depositFunds(uint256 amount) external nonReentrant whenNotPaused {
        if (!roleManager.isInsurer(msg.sender)) revert CallerNotInsurer();
        if (amount == 0) revert ZeroAmount();
        uint256 balanceBefore = asset.balanceOf(address(this));
        asset.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = asset.balanceOf(address(this)) - balanceBefore;
        if (received != amount) revert UnsupportedToken(amount, received);
        insurerBalances[msg.sender] += amount;
        totalInsurerBalance += amount;
        emit FundsDeposited(msg.sender, amount);
    }

    function withdrawFunds(uint256 amount, address to) external nonReentrant {
        if (!roleManager.isInsurer(msg.sender)) revert CallerNotInsurer();
        if (amount == 0) revert ZeroAmount();
        if (to == address(0)) revert ZeroRecipient();
        uint256 available = insurerBalances[msg.sender];
        if (amount > available) revert InsufficientInsurerBalance(available, amount);
        uint256 outstanding = claimRegistry.outstandingApproved(msg.sender);
        uint256 freeBalance = available > outstanding ? available - outstanding : 0;
        if (amount > freeBalance) revert InsufficientInsurerBalance(freeBalance, amount);

        insurerBalances[msg.sender] = available - amount;
        totalInsurerBalance -= amount;
        asset.safeTransfer(to, amount);
        emit FundsWithdrawn(msg.sender, to, amount);
    }

    function canSettle(uint256 claimId) public view returns (bool) {
        if (settled[claimId]) return false;
        try claimRegistry.getPayoutInfo(claimId) returns (
            address claimant,
            address insurer,
            uint256 approvedAmount,
            IClaimRegistry.ClaimStatus status
        ) {
            if (claimant == address(0) || insurer == address(0) || approvedAmount == 0) return false;
            if (status != IClaimRegistry.ClaimStatus.Approved) return false;
            if (insurerBalances[insurer] < approvedAmount) return false;
            if (asset.balanceOf(address(this)) < approvedAmount) return false;
            return true;
        } catch {
            return false;
        }
    }

    function settleClaim(uint256 claimId) external nonReentrant whenNotPaused {
        if (settled[claimId]) revert ClaimNotSettled(claimId);
        (address claimant, address insurer, uint256 approvedAmount, IClaimRegistry.ClaimStatus status) =
            claimRegistry.getPayoutInfo(claimId);
        if (status != IClaimRegistry.ClaimStatus.Approved) revert ClaimNotApproved(claimId);

        uint256 available = insurerBalances[insurer];
        if (approvedAmount > available) revert InsufficientInsurerBalance(available, approvedAmount);
        uint256 vaultBalance = asset.balanceOf(address(this));
        if (approvedAmount > vaultBalance) revert InsufficientVaultLiquidity(vaultBalance, approvedAmount);

        settled[claimId] = true;
        insurerBalances[insurer] = available - approvedAmount;
        totalInsurerBalance -= approvedAmount;

        claimRegistry.markPaid(claimId);
        asset.safeTransfer(claimant, approvedAmount);
        emit ClaimSettled(claimId, insurer, claimant, approvedAmount);
    }
}
