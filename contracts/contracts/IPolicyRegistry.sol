// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IPolicyRegistry
/// @notice Interface for issuing, managing and querying ClaimChain policies.
interface IPolicyRegistry {
    /// @notice The category of coverage sold with a policy.
    enum PolicyType {
        Health,
        Vehicle,
        Life,
        Property
    }

    /// @notice The lifecycle state of a policy.
    enum PolicyStatus {
        Active,
        Pending,
        Expired,
        Lapsed
    }

    /// @notice The complete on-chain record of a policy.
    struct Policy {
        uint256 id;
        address holder;
        PolicyType policyType;
        uint256 coverageAmount;
        uint256 coverageUsed;
        uint256 premium;
        uint256 startDate;
        uint256 endDate;
        PolicyStatus status;
        bytes32 termsHash;
        address issuer;
        uint256 issuedAt;
    }

    /// @notice Emitted when a new policy is issued.
    /// @param id The newly assigned policy id.
    /// @param holder The policy holder.
    /// @param issuer The insurer that issued the policy.
    /// @param policyType The category of coverage.
    /// @param coverageAmount The total covered amount.
    /// @param termsHash The hash of the agreed policy terms.
    event PolicyIssued(
        uint256 indexed id,
        address indexed holder,
        address indexed issuer,
        PolicyType policyType,
        uint256 coverageAmount,
        bytes32 termsHash
    );

    /// @notice Emitted when a policy changes status.
    /// @param id The policy id.
    /// @param oldStatus The status before the change.
    /// @param newStatus The status after the change.
    /// @param actor The account that triggered the change.
    event PolicyStatusChanged(
        uint256 indexed id,
        PolicyStatus oldStatus,
        PolicyStatus newStatus,
        address indexed actor
    );

    /// @notice Emitted when coverage is consumed by the claim registry.
    /// @param id The policy id.
    /// @param amount The amount consumed.
    /// @param remaining The remaining coverage after consumption.
    event CoverageConsumed(
        uint256 indexed id,
        uint256 amount,
        uint256 remaining
    );

    /// @notice Emitted when the claim registry address is changed.
    /// @param oldAddr The previous claim registry address.
    /// @param newAddr The new claim registry address.
    event ClaimRegistrySet(address indexed oldAddr, address indexed newAddr);

    /// @notice Issues a new policy.
    /// @param holder The policy holder address.
    /// @param policyType The category of coverage.
    /// @param coverageAmount The total covered amount.
    /// @param premium The policy premium.
    /// @param startDate The first active timestamp.
    /// @param endDate The timestamp after which the policy is expired.
    /// @param termsHash The hash of the agreed policy terms.
    /// @return The newly assigned policy id.
    function issuePolicy(
        address holder,
        PolicyType policyType,
        uint256 coverageAmount,
        uint256 premium,
        uint256 startDate,
        uint256 endDate,
        bytes32 termsHash
    ) external returns (uint256);

    /// @notice Suspends an active policy.
    /// @param id The policy id.
    function suspendPolicy(uint256 id) external;

    /// @notice Reactivates a suspended policy before its end date.
    /// @param id The policy id.
    function reactivatePolicy(uint256 id) external;

    /// @notice Cancels a policy, making it terminal.
    /// @param id The policy id.
    function cancelPolicy(uint256 id) external;

    /// @notice Marks a past-due policy as expired.
    /// @param id The policy id.
    function markExpired(uint256 id) external;

    /// @notice Checks whether a policy is currently active.
    /// @param id The policy id.
    /// @return True when active and within the policy period.
    function isActive(uint256 id) external view returns (bool);

    /// @notice Returns the unconsumed coverage of a policy.
    /// @param id The policy id.
    /// @return The remaining coverage amount.
    function remainingCoverage(uint256 id) external view returns (uint256);

    /// @notice Sets the claim registry allowed to consume coverage.
    /// @param claimRegistry The new claim registry address.
    function setClaimRegistry(address claimRegistry) external;

    /// @notice Consumes coverage after a claim is approved.
    /// @param id The policy id.
    /// @param amount The amount to consume.
    /// @param claimSubmittedAt Timestamp when the claim was submitted.
    function consumeCoverage(
        uint256 id,
        uint256 amount,
        uint256 claimSubmittedAt
    ) external;

    /// @notice Returns a policy by id.
    /// @param id The policy id.
    /// @return The stored policy record.
    function getPolicy(uint256 id) external view returns (Policy memory);

    /// @notice Returns the number of policies issued.
    /// @return The latest policy id.
    function policyCount() external view returns (uint256);

    /// @notice Returns policy ids held by an address with bounded pagination.
    /// @param holder The policy holder address.
    /// @param offset The index in the holder's policy list to start from.
    /// @param limit The maximum number of ids to return.
    /// @return A page of policy ids.
    function policiesOfHolder(
        address holder,
        uint256 offset,
        uint256 limit
    ) external view returns (uint256[] memory);
}
