// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockERC20FailTransfer is ERC20 {
    bool public failTransfer;
    bool public failTransferFrom;
    constructor() ERC20("Fail", "FAIL") { _mint(msg.sender, 1_000_000e6); }
    function decimals() public pure override returns (uint8) { return 6; }
    function setFailTransfer(bool v) external { failTransfer = v; }
    function setFailTransferFrom(bool v) external { failTransferFrom = v; }
    function transfer(address to, uint256 amount) public override returns (bool) {
        if (failTransfer) return false;
        return super.transfer(to, amount);
    }
    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        if (failTransferFrom) return false;
        return super.transferFrom(from, to, amount);
    }
}
