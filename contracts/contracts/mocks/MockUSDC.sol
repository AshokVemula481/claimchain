// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IRoleManager} from "../IRoleManager.sol";

/// @title MockUSDC
/// @notice Demo-only 6-decimal ERC20 used by local/hardhat/sepolia deployments.
contract MockUSDC is ERC20 {
    IRoleManager public immutable roleManager;

    error ZeroRoleManager();
    error CallerNotAdmin();
    error ZeroRecipient();

    constructor(address roleManagerAddress) ERC20("Mock USDC", "USDC") {
        if (roleManagerAddress == address(0)) revert ZeroRoleManager();
        roleManager = IRoleManager(roleManagerAddress);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        if (!roleManager.isAdmin(msg.sender)) revert CallerNotAdmin();
        if (to == address(0)) revert ZeroRecipient();
        _mint(to, amount);
    }
}
