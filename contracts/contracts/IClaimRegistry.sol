// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IClaimRegistry
/// @notice Interface for ClaimChain claim submission, verification, and lifecycle tracking.
interface IClaimRegistry {
    /// @notice Lifecycle state of a claim, matching the frontend claim status model.
    enum ClaimStatus {
        Submitted,
        UnderVerification,
        InfoRequested,
        Verified,
        Approved,
        Rejected,
        Paid
    }

    /// @notice Complete on-chain claim record.
    struct Claim {
        uint256 id;
        uint256 policyId;
        address claimant;
        uint256 claimedAmount;
        uint256 approvedAmount;
        ClaimStatus status;
        bytes32 incidentHash;
        bytes32[] documentHashes;
        address assignedVerifier;
        bytes32 reportHash;
        uint8 confidence;
        bool flagged;
        uint256 submittedAt;
        uint256 updatedAt;
    }

    /// @notice Emitted when a claim is submitted.
    event ClaimSubmitted(
        uint256 indexed claimId,
        uint256 indexed policyId,
        address indexed claimant,
        uint256 claimedAmount,
        bytes32 incidentHash,
        bytes32[] documentHashes
    );

    /// @notice Emitted when a verifier is assigned to a claim.
    event ClaimAssigned(
        uint256 indexed claimId,
        address indexed verifier,
        address indexed assignedBy
    );

    /// @notice Emitted when evidence is verified.
    event EvidenceVerified(
        uint256 indexed claimId,
        address indexed verifier,
        bytes32 reportHash,
        uint8 confidence
    );

    /// @notice Emitted when a claim is flagged during verification.
    event ClaimFlagged(
        uint256 indexed claimId,
        address indexed verifier,
        bytes32 reportHash,
        uint8 confidence
    );

    /// @notice Emitted when additional information is requested.
    event InfoRequested(
        uint256 indexed claimId,
        address indexed requestedBy,
        bytes32 noteHash
    );

    /// @notice Emitted when claimant provides additional information.
    event InfoProvided(uint256 indexed claimId, bytes32[] newDocumentHashes);

    /// @notice Emitted when a claim is approved.
    event ClaimApproved(
        uint256 indexed claimId,
        address indexed insurer,
        uint256 approvedAmount,
        bytes32 reasonHash
    );

    /// @notice Emitted when a claim is rejected.
    event ClaimRejected(
        uint256 indexed claimId,
        address indexed insurer,
        bytes32 reasonHash
    );

    /// @notice Emitted when a claim is paid by the payout vault.
    event ClaimPaid(uint256 indexed claimId, uint256 approvedAmount);

    /// @notice Emitted when the payout vault is changed.
    event PayoutVaultSet(address indexed oldVault, address indexed newVault);

    /// @notice Emitted on every claim status transition for audit indexing.
    event ClaimStatusChanged(
        uint256 indexed claimId,
        ClaimStatus oldStatus,
        ClaimStatus newStatus,
        address indexed actor
    );

    /// @notice Submits a new claim.
    function submitClaim(
        uint256 policyId,
        uint256 claimedAmount,
        bytes32 incidentHash,
        bytes32[] calldata documentHashes
    ) external returns (uint256);

    /// @notice Assigns a verifier to a submitted claim.
    function assignVerifier(uint256 claimId, address verifier) external;

    /// @notice Allows a verifier to self-assign a submitted claim.
    function claimForVerification(uint256 claimId) external;

    /// @notice Verifies a claim under verification.
    function verifyClaim(uint256 claimId, bytes32 reportHash, uint8 confidence) external;

    /// @notice Flags a claim under verification.
    function flagClaim(uint256 claimId, bytes32 reportHash, uint8 confidence) external;

    /// @notice Requests additional information for a claim.
    function requestInfo(uint256 claimId, bytes32 noteHash) external;

    /// @notice Provides additional information for an info-requested claim.
    function respondToInfo(uint256 claimId, bytes32[] calldata newDocumentHashes) external;

    /// @notice Approves a verified claim and reserves coverage.
    function approveClaim(
        uint256 claimId,
        uint256 approvedAmount,
        bytes32 reasonHash
    ) external;

    /// @notice Rejects a claim and releases its document hashes.
    function rejectClaim(uint256 claimId, bytes32 reasonHash) external;

    /// @notice Sets the payout vault address.
    function setPayoutVault(address vault) external;

    /// @notice Marks an approved claim as paid. Callable only by payout vault.
    function markPaid(uint256 claimId) external;

    /// @notice Returns payout info for a claim.
    function getPayoutInfo(
        uint256 claimId
    )
        external
        view
        returns (address claimant, address issuer, uint256 approvedAmount, ClaimStatus status);

    /// @notice Returns a claim by id.
    function getClaim(uint256 claimId) external view returns (Claim memory);

    /// @notice Returns the number of submitted claims.
    function claimCount() external view returns (uint256);

    /// @notice Returns claim ids for a claimant with bounded pagination.
    function claimsOfClaimant(
        address claimant,
        uint256 offset,
        uint256 limit
    ) external view returns (uint256[] memory);

    /// @notice Returns the live claim id that owns a document hash, or zero.
    function documentOwner(bytes32 hash) external view returns (uint256);

    /// @notice Returns total approved amount not yet marked paid for an issuer.
    function outstandingApproved(address issuer) external view returns (uint256);
}
