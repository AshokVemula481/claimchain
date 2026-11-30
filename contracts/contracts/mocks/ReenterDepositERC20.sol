// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {PayoutVault} from "../PayoutVault.sol";

contract ReenterDepositERC20 is ERC20 {
    PayoutVault public vault;
    bool public entered;
    constructor() ERC20("Re", "RE") {}
    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function setVault(address v) external { vault = PayoutVault(v); }
    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        if (!entered && address(vault) != address(0)) {
            entered = true;
            vault.depositFunds(1);
        }
        return super.transferFrom(from, to, amount);
    }
}
