// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ClaimRegistry} from "../ClaimRegistry.sol";

/// @dev Test-only harness to cover internal helpers.
contract ClaimRegistryHarness is ClaimRegistry {
    constructor(
        address roleManagerAddress,
        address policyRegistryAddress
    ) ClaimRegistry(roleManagerAddress, policyRegistryAddress) {}

    function releaseClaimDocumentsForTest(uint256 claimId) external {
        _releaseClaimDocuments(claimId);
    }
}
