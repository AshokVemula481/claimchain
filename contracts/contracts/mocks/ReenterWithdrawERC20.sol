// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {PayoutVault} from "../PayoutVault.sol";

contract ReenterWithdrawERC20 is ERC20 {
    PayoutVault public vault;
    address public withdrawTo;
    bool public entered;
    constructor() ERC20("RW", "RW") {}
    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function setVault(address v) external { vault = PayoutVault(v); }
    function setWithdrawTo(address t) external { withdrawTo = t; }
    function transfer(address to, uint256 amount) public override returns (bool) {
        if (!entered && address(vault) != address(0)) {
            entered = true;
            vault.withdrawFunds(1, withdrawTo);
        }
        return super.transfer(to, amount);
    }
}
