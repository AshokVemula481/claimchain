// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {IClaimRegistry} from "../IClaimRegistry.sol";

contract MockClaimRegistryForVault {
    struct Payout { address claimant; address issuer; uint256 approvedAmount; IClaimRegistry.ClaimStatus status; }
    mapping(uint256 => Payout) public payouts;
    mapping(address => uint256) public outstandingApproved;
    address public payoutVault;
    function setPayout(uint256 id, address c, address i, uint256 a, IClaimRegistry.ClaimStatus s) external { payouts[id]=Payout(c,i,a,s); }
    function setOutstanding(address i, uint256 a) external { outstandingApproved[i]=a; }
    function getPayoutInfo(uint256 id) external view returns (address,address,uint256,IClaimRegistry.ClaimStatus) {
        Payout memory p=payouts[id]; return (p.claimant,p.issuer,p.approvedAmount,p.status);
    }
    function markPaid(uint256) external {}
}
