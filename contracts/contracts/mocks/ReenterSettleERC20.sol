// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {PayoutVault} from "../PayoutVault.sol";

contract ReenterSettleERC20 is ERC20 {
    PayoutVault public vault;
    uint256 public claimId;
    bool public entered;
    constructor() ERC20("RS", "RS") {}
    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function setVault(address v) external { vault = PayoutVault(v); }
    function setClaim(uint256 id) external { claimId = id; }
    function transfer(address to, uint256 amount) public override returns (bool) {
        if (!entered && address(vault) != address(0)) {
            entered = true;
            vault.settleClaim(claimId);
        }
        return super.transfer(to, amount);
    }
}
