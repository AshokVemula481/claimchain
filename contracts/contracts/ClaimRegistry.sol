// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IRoleManager} from "./IRoleManager.sol";
import {IPolicyRegistry} from "./IPolicyRegistry.sol";
import {IClaimRegistry} from "./IClaimRegistry.sol";

/// @title ClaimRegistry
/// @notice Manages claim submission, verification, decision, and payout handoff.
/// @dev C-2 completes approve/reject/markPaid; C-3/C-4 may extend around this contract.
contract ClaimRegistry is IClaimRegistry {
    /// @notice Role manager used for access control checks.
    IRoleManager public immutable roleManager;
    /// @notice Policy registry used for policy ownership, status, and coverage checks.
    IPolicyRegistry public immutable policyRegistry;
    /// @notice Maximum documents allowed in a single submission or response.
    uint256 public constant MAX_DOCUMENTS = 10;
    /// @notice Maximum total documents attached to one claim.
    uint256 public constant MAX_TOTAL_DOCUMENTS = 20;
    /// @notice Maximum page size for claimant pagination.
    uint256 public constant MAX_PAGE_SIZE = 100;

    /// @notice Total approved amount not yet marked paid, per policy.
    mapping(address => uint256) public outstandingApproved;

    uint256 private _claimCount;
    address public payoutVault;

    struct ClaimRecord {
        uint128 id;
        uint128 policyId;
        address claimant;
        ClaimStatus status;
        uint8 confidence;
        bool flagged;
        uint40 submittedAt;
        uint128 claimedAmount;
        uint128 approvedAmount;
        bytes32 incidentHash;
        bytes32[] documentHashes;
        address assignedVerifier;
        uint40 updatedAt;
        bytes32 reportHash;
    }

    mapping(uint256 => ClaimRecord) private _claims;
    mapping(address => uint256[]) private _claimantClaimIds;
    mapping(bytes32 => uint256) private _documentOwner;

    error ZeroRoleManager();
    error ZeroPolicyRegistry();
    error ClaimNotFound(uint256 claimId);
    error CallerNotHolder(uint256 policyId);
    error PolicyInactive(uint256 policyId);
    error ZeroClaimedAmount();
    error CoverageExceeded(uint256 policyId, uint256 claimedAmount, uint256 remaining);
    error ZeroIncidentHash();
    error InvalidDocumentCount(uint256 count);
    error ZeroDocumentHash(uint256 index);
    error DuplicateDocumentInCall(bytes32 hash);
    error DuplicateDocument(bytes32 hash, uint256 existingClaimId);
    error CallerNotInsurerOrAdmin();
    error VerifierRoleRequired(address verifier);
    error ConflictOfInterest(address verifier);
    error InvalidStatusTransition(ClaimStatus current, ClaimStatus attempted);
    error CallerNotVerifier();
    error CallerNotAssignedVerifier(uint256 claimId);
    error InvalidConfidence(uint8 confidence);
    error ZeroReportHash();
    error ZeroNoteHash();
    error CallerNotClaimant(uint256 claimId);
    error CallerNotAuthorizedForInfoRequest(uint256 claimId);
    error TotalDocumentsExceeded(uint256 total, uint256 max);
    error CallerNotAdmin();
    error ZeroPayoutVault();
    error CallerNotPayoutVault();
    error ZeroApprovedAmount();
    error ApprovedAmountExceedsClaim(uint256 approvedAmount, uint256 claimedAmount);
    error ZeroReasonHash();

    /// @notice Creates a claim registry.
    /// @param roleManagerAddress Role manager address.
    /// @param policyRegistryAddress Policy registry address.
    constructor(address roleManagerAddress, address policyRegistryAddress) {
        if (roleManagerAddress == address(0)) revert ZeroRoleManager();
        if (policyRegistryAddress == address(0)) revert ZeroPolicyRegistry();
        roleManager = IRoleManager(roleManagerAddress);
        policyRegistry = IPolicyRegistry(policyRegistryAddress);
    }

    /// @notice Submits a new claim for an active policy.
    function submitClaim(
        uint256 policyId,
        uint256 claimedAmount,
        bytes32 incidentHash,
        bytes32[] calldata documentHashes
    ) external override returns (uint256 claimId) {
        IPolicyRegistry.Policy memory policy = policyRegistry.getPolicy(policyId);
        if (msg.sender != policy.holder) revert CallerNotHolder(policyId);
        if (!policyRegistry.isActive(policyId)) revert PolicyInactive(policyId);
        if (claimedAmount == 0) revert ZeroClaimedAmount();
        uint256 remaining = policyRegistry.remainingCoverage(policyId);
        if (claimedAmount > remaining) {
            revert CoverageExceeded(policyId, claimedAmount, remaining);
        }
        if (incidentHash == bytes32(0)) revert ZeroIncidentHash();
        _validateNewDocumentHashes(documentHashes);

        claimId = ++_claimCount;
        uint40 submittedAt = uint40(block.timestamp);
        ClaimRecord storage claim = _claims[claimId];
        claim.id = uint128(claimId);
        claim.policyId = uint128(policyId);
        claim.claimant = msg.sender;
        claim.claimedAmount = uint128(claimedAmount);
        claim.approvedAmount = 0;
        claim.status = ClaimStatus.Submitted;
        claim.incidentHash = incidentHash;
        claim.assignedVerifier = address(0);
        claim.reportHash = bytes32(0);
        claim.confidence = 0;
        claim.flagged = false;
        claim.submittedAt = submittedAt;
        claim.updatedAt = submittedAt;

        _appendNewDocuments(claim, documentHashes);
        _claimantClaimIds[msg.sender].push(claimId);

        emit ClaimSubmitted(
            claimId,
            policyId,
            msg.sender,
            claimedAmount,
            incidentHash,
            documentHashes
        );
        emit ClaimStatusChanged(
            claimId,
            ClaimStatus.Submitted,
            ClaimStatus.Submitted,
            msg.sender
        );
    }

    /// @notice Assigns a verifier to a submitted claim.
    function assignVerifier(uint256 claimId, address verifier) external override {
        if (!roleManager.isInsurer(msg.sender) && !roleManager.isAdmin(msg.sender)) {
            revert CallerNotInsurerOrAdmin();
        }
        ClaimRecord storage claim = _getClaim(claimId);
        _requireStatus(claim.status, ClaimStatus.Submitted);
        _requireAssignableVerifier(claim, verifier);

        claim.assignedVerifier = verifier;
        _transition(claim, ClaimStatus.UnderVerification, msg.sender);
        emit ClaimAssigned(claimId, verifier, msg.sender);
    }

    /// @notice Allows a verifier to self-assign a submitted claim.
    function claimForVerification(uint256 claimId) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        _requireStatus(claim.status, ClaimStatus.Submitted);
        _requireAssignableVerifier(claim, msg.sender);

        claim.assignedVerifier = msg.sender;
        _transition(claim, ClaimStatus.UnderVerification, msg.sender);
        emit ClaimAssigned(claimId, msg.sender, msg.sender);
    }

    /// @notice Verifies a claim as the assigned verifier.
    function verifyClaim(
        uint256 claimId,
        bytes32 reportHash,
        uint8 confidence
    ) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        _requireAssignedVerifier(claim);
        _requireStatus(claim.status, ClaimStatus.UnderVerification);
        _requireReport(reportHash, confidence);

        claim.reportHash = reportHash;
        claim.confidence = confidence;
        claim.flagged = false;
        _transition(claim, ClaimStatus.Verified, msg.sender);
        emit EvidenceVerified(claimId, msg.sender, reportHash, confidence);
    }

    /// @notice Flags a claim as the assigned verifier.
    /// @dev Mirrors frontend behavior: flag moves claim to InfoRequested and marks it flagged.
    function flagClaim(
        uint256 claimId,
        bytes32 reportHash,
        uint8 confidence
    ) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        _requireAssignedVerifier(claim);
        _requireStatus(claim.status, ClaimStatus.UnderVerification);
        _requireReport(reportHash, confidence);

        claim.reportHash = reportHash;
        claim.confidence = confidence;
        claim.flagged = true;
        _transition(claim, ClaimStatus.InfoRequested, msg.sender);
        emit ClaimFlagged(claimId, msg.sender, reportHash, confidence);
    }

    /// @notice Requests additional information from the claimant.
    function requestInfo(uint256 claimId, bytes32 noteHash) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        if (noteHash == bytes32(0)) revert ZeroNoteHash();
        if (
            claim.status != ClaimStatus.UnderVerification &&
            claim.status != ClaimStatus.Verified
        ) {
            revert InvalidStatusTransition(claim.status, ClaimStatus.InfoRequested);
        }

        bool isAssignedVerifier = msg.sender == claim.assignedVerifier &&
            roleManager.isVerifier(msg.sender);
        if (!isAssignedVerifier) {
            _requireIssuerOrAdmin(claim.policyId);
        }

        _transition(claim, ClaimStatus.InfoRequested, msg.sender);
        emit InfoRequested(claimId, msg.sender, noteHash);
    }

    /// @notice Responds to an info request with new documents.
    function respondToInfo(
        uint256 claimId,
        bytes32[] calldata newDocumentHashes
    ) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        if (msg.sender != claim.claimant) revert CallerNotClaimant(claimId);
        _requireStatus(claim.status, ClaimStatus.InfoRequested);
        _validateNewDocumentHashes(newDocumentHashes);
        uint256 total = claim.documentHashes.length + newDocumentHashes.length;
        if (total > MAX_TOTAL_DOCUMENTS) {
            revert TotalDocumentsExceeded(total, MAX_TOTAL_DOCUMENTS);
        }

        _appendNewDocuments(claim, newDocumentHashes);
        _transition(claim, ClaimStatus.UnderVerification, msg.sender);
        emit InfoProvided(claimId, newDocumentHashes);
    }

    /// @notice Approves a verified claim and reserves policy coverage.
    function approveClaim(
        uint256 claimId,
        uint256 approvedAmount,
        bytes32 reasonHash
    ) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        _requireIssuerOrAdmin(claim.policyId);
        _requireNotClaimant(claim);
        if (claim.status != ClaimStatus.Verified) {
            revert InvalidStatusTransition(claim.status, ClaimStatus.Approved);
        }
        if (reasonHash == bytes32(0)) revert ZeroReasonHash();
        if (approvedAmount == 0) revert ZeroApprovedAmount();
        if (approvedAmount > claim.claimedAmount) {
            revert ApprovedAmountExceedsClaim(approvedAmount, claim.claimedAmount);
        }

        policyRegistry.consumeCoverage(claim.policyId, approvedAmount, claim.submittedAt);
        claim.approvedAmount = uint128(approvedAmount);
        IPolicyRegistry.Policy memory policy = policyRegistry.getPolicy(claim.policyId);
        outstandingApproved[policy.issuer] += approvedAmount;
        _transition(claim, ClaimStatus.Approved, msg.sender);
        emit ClaimApproved(claimId, msg.sender, approvedAmount, reasonHash);
    }

    /// @notice Rejects a claim and releases its document hashes for resubmission.
    function rejectClaim(uint256 claimId, bytes32 reasonHash) external override {
        ClaimRecord storage claim = _getClaim(claimId);
        _requireIssuerOrAdmin(claim.policyId);
        _requireNotClaimant(claim);
        if (claim.status != ClaimStatus.Verified) {
            revert InvalidStatusTransition(claim.status, ClaimStatus.Rejected);
        }
        if (reasonHash == bytes32(0)) revert ZeroReasonHash();

        _releaseClaimDocuments(claimId);
        _transition(claim, ClaimStatus.Rejected, msg.sender);
        emit ClaimRejected(claimId, msg.sender, reasonHash);
    }

    /// @notice Sets the payout vault allowed to mark claims paid.
    function setPayoutVault(address vault) external override {
        if (!roleManager.isAdmin(msg.sender)) revert CallerNotAdmin();
        if (vault == address(0)) revert ZeroPayoutVault();
        address oldVault = payoutVault;
        payoutVault = vault;
        emit PayoutVaultSet(oldVault, vault);
    }

    /// @notice Marks an approved claim as paid. Callable only by payout vault.
    function markPaid(uint256 claimId) external override {
        if (msg.sender != payoutVault) revert CallerNotPayoutVault();
        ClaimRecord storage claim = _getClaim(claimId);
        _requireStatus(claim.status, ClaimStatus.Approved);
        IPolicyRegistry.Policy memory policy = policyRegistry.getPolicy(claim.policyId);
        outstandingApproved[policy.issuer] -= claim.approvedAmount;
        _transition(claim, ClaimStatus.Paid, msg.sender);
        emit ClaimPaid(claimId, claim.approvedAmount);
    }

    /// @notice Returns lightweight payout info for Section D vault integration.
    function getPayoutInfo(
        uint256 claimId
    )
        external
        view
        override
        returns (address claimant, address issuer, uint256 approvedAmount, ClaimStatus status)
    {
        ClaimRecord storage claim = _getClaim(claimId);
        IPolicyRegistry.Policy memory policy = policyRegistry.getPolicy(claim.policyId);
        return (claim.claimant, policy.issuer, uint256(claim.approvedAmount), claim.status);
    }

    /// @notice Returns a claim by id.
    function getClaim(uint256 claimId) external view override returns (Claim memory) {
        return _toClaim(_getClaim(claimId));
    }

    /// @notice Returns the number of submitted claims.
    function claimCount() external view override returns (uint256) {
        return _claimCount;
    }

    /// @notice Returns claimant claim ids with bounded pagination.
    function claimsOfClaimant(
        address claimant,
        uint256 offset,
        uint256 limit
    ) external view override returns (uint256[] memory) {
        uint256[] storage ids = _claimantClaimIds[claimant];
        uint256 length = ids.length;
        if (offset >= length || limit == 0) return new uint256[](0);

        uint256 pageLimit = limit > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : limit;
        uint256 available = length - offset;
        if (pageLimit > available) pageLimit = available;

        uint256[] memory page = new uint256[](pageLimit);
        for (uint256 i = 0; i < pageLimit; i++) {
            page[i] = ids[offset + i];
        }
        return page;
    }

    /// @notice Returns the live claim id that owns a document hash.
    function documentOwner(bytes32 hash) external view override returns (uint256) {
        return _documentOwner[hash];
    }

    /// @notice Releases document hashes owned by a claim. Used on rejection.
    function _releaseClaimDocuments(uint256 claimId) internal {
        bytes32[] storage hashes = _claims[claimId].documentHashes;
        for (uint256 i = 0; i < hashes.length; i++) {
            _documentOwner[hashes[i]] = 0;
        }
    }

    /// @notice Requires caller to be the policy issuer or an admin. Reused by C-2.
    function _requireIssuerOrAdmin(uint256 policyId) internal view {
        IPolicyRegistry.Policy memory policy = policyRegistry.getPolicy(policyId);
        if (msg.sender != policy.issuer && !roleManager.isAdmin(msg.sender)) {
            revert CallerNotAuthorizedForInfoRequest(policyId);
        }
    }

    function _requireNotClaimant(ClaimRecord storage claim) internal view {
        if (msg.sender == claim.claimant) revert ConflictOfInterest(msg.sender);
    }

    function _getClaim(uint256 claimId) internal view returns (ClaimRecord storage) {
        if (claimId == 0 || claimId > _claimCount) revert ClaimNotFound(claimId);
        return _claims[claimId];
    }

    function _requireStatus(ClaimStatus current, ClaimStatus expected) internal pure {
        if (current != expected) revert InvalidStatusTransition(current, expected);
    }

    function _requireAssignableVerifier(ClaimRecord storage claim, address verifier) internal view {
        if (!roleManager.isVerifier(verifier)) revert VerifierRoleRequired(verifier);
        if (verifier == claim.claimant) revert ConflictOfInterest(verifier);
    }

    function _requireAssignedVerifier(ClaimRecord storage claim) internal view {
        if (!roleManager.isVerifier(msg.sender)) revert CallerNotVerifier();
        if (msg.sender != claim.assignedVerifier) {
            revert CallerNotAssignedVerifier(claim.id);
        }
    }

    function _requireReport(bytes32 reportHash, uint8 confidence) internal pure {
        if (reportHash == bytes32(0)) revert ZeroReportHash();
        if (confidence > 100) revert InvalidConfidence(confidence);
    }

    function _validateNewDocumentHashes(bytes32[] calldata documentHashes) internal view {
        uint256 count = documentHashes.length;
        if (count == 0 || count > MAX_DOCUMENTS) revert InvalidDocumentCount(count);

        for (uint256 i = 0; i < count;) {
            bytes32 hash = documentHashes[i];
            if (hash == bytes32(0)) revert ZeroDocumentHash(i);
            uint256 owner = _documentOwner[hash];
            if (owner != 0) revert DuplicateDocument(hash, owner);
            for (uint256 j = i + 1; j < count;) {
                if (hash == documentHashes[j]) revert DuplicateDocumentInCall(hash);
                unchecked {
                    ++j;
                }
            }
            unchecked {
                ++i;
            }
        }
    }

    function _appendNewDocuments(ClaimRecord storage claim, bytes32[] calldata documentHashes) internal {
        uint256 claimId = claim.id;
        uint256 count = documentHashes.length;
        for (uint256 i = 0; i < count;) {
            bytes32 hash = documentHashes[i];
            _documentOwner[hash] = claimId;
            claim.documentHashes.push(hash);
            unchecked {
                ++i;
            }
        }
    }

    function _transition(ClaimRecord storage claim, ClaimStatus newStatus, address actor) internal {
        ClaimStatus oldStatus = claim.status;
        claim.status = newStatus;
        claim.updatedAt = uint40(block.timestamp);
        emit ClaimStatusChanged(claim.id, oldStatus, newStatus, actor);
    }

    function _toClaim(ClaimRecord storage claim) internal view returns (Claim memory) {
        return Claim({
            id: claim.id,
            policyId: claim.policyId,
            claimant: claim.claimant,
            claimedAmount: claim.claimedAmount,
            approvedAmount: claim.approvedAmount,
            status: claim.status,
            incidentHash: claim.incidentHash,
            documentHashes: claim.documentHashes,
            assignedVerifier: claim.assignedVerifier,
            reportHash: claim.reportHash,
            confidence: claim.confidence,
            flagged: claim.flagged,
            submittedAt: claim.submittedAt,
            updatedAt: claim.updatedAt
        });
    }
}
