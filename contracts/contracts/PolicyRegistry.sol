// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IRoleManager} from "./IRoleManager.sol";
import {IPolicyRegistry} from "./IPolicyRegistry.sol";

/// @title PolicyRegistry
/// @notice Stores ClaimChain policies and controls their status and coverage.
/// @dev Uses IRoleManager for authorization and keeps all amounts unit-agnostic.
contract PolicyRegistry is IPolicyRegistry {
    /// @notice The role manager consulted for admin and insurer checks.
    IRoleManager public immutable roleManager;

    /// @notice The only address allowed to consume coverage.
    address public claimRegistry;

    /// @notice The maximum number of policy ids returned by one page.
    uint256 public constant MAX_PAGE_SIZE = 100;

    uint256 private _policyCount;

    struct PolicyRecord {
        uint128 id;
        uint128 coverageAmount;
        address holder;
        PolicyType policyType;
        PolicyStatus status;
        uint40 startDate;
        uint40 endDate;
        uint128 coverageUsed;
        uint128 premium;
        bytes32 termsHash;
        address issuer;
        uint40 issuedAt;
    }

    mapping(uint256 => PolicyRecord) private _policies;
    mapping(address => uint256[]) private _holderPolicyIds;

    /// @notice Reverted when the role manager is the zero address.
    error ZeroRoleManager();
    /// @notice Reverted when an unauthorized caller tries to issue a policy.
    error CallerNotInsurer();
    /// @notice Reverted when a non-admin caller changes the claim registry.
    error CallerNotAdmin();
    /// @notice Reverted when a status change caller is neither issuer nor admin.
    error CallerNotIssuerOrAdmin();
    /// @notice Reverted when a caller other than the claim registry consumes coverage.
    error CallerNotClaimRegistry();
    /// @notice Reverted when the holder is the zero address.
    error ZeroHolder();
    /// @notice Reverted when coverage is zero.
    error ZeroCoverageAmount();
    /// @notice Reverted when the policy period is invalid.
    error InvalidPolicyPeriod();
    /// @notice Reverted when the end date is not in the future.
    error PolicyAlreadyEnded();
    /// @notice Reverted when the terms hash is zero.
    error ZeroTermsHash();
    /// @notice Reverted when a policy id does not exist.
    error PolicyNotFound(uint256 id);
    /// @notice Reverted when a policy cannot move to the requested status.
    error InvalidStatusTransition(PolicyStatus current, PolicyStatus attempted);
    /// @notice Reverted when a suspended policy is past its end date.
    error PolicyEnded(uint256 id);
    /// @notice Reverted when a policy is not past its end date.
    error PolicyNotExpired(uint256 id);
    /// @notice Reverted when coverage is consumed from a suspended/cancelled policy or invalid period.
    error PolicyNotConsumable(uint256 id, PolicyStatus status);
    /// @notice Reverted when claim submission time is outside the policy period.
    error ClaimSubmissionOutsidePolicyPeriod(uint256 id, uint256 claimSubmittedAt);
    /// @notice Reverted when a consumption amount exceeds remaining coverage.
    error CoverageExceeded(uint256 id, uint256 requested, uint256 remaining);

    /// @notice Creates a policy registry.
    /// @param roleManagerAddress The role manager used for authorization.
    constructor(address roleManagerAddress) {
        if (roleManagerAddress == address(0)) {
            revert ZeroRoleManager();
        }
        roleManager = IRoleManager(roleManagerAddress);
    }

    /// @notice Issues a new policy as an insurer.
    /// @param holder The policy holder address.
    /// @param policyType The category of coverage.
    /// @param coverageAmount The total covered amount.
    /// @param premium The policy premium.
    /// @param startDate The first active timestamp.
    /// @param endDate The timestamp after which the policy is expired.
    /// @param termsHash The hash of the agreed policy terms.
    /// @return id The newly assigned policy id.
    function issuePolicy(
        address holder,
        PolicyType policyType,
        uint256 coverageAmount,
        uint256 premium,
        uint256 startDate,
        uint256 endDate,
        bytes32 termsHash
    ) external override returns (uint256 id) {
        if (!roleManager.isInsurer(msg.sender)) {
            revert CallerNotInsurer();
        }
        if (holder == address(0)) {
            revert ZeroHolder();
        }
        if (coverageAmount == 0) {
            revert ZeroCoverageAmount();
        }
        if (endDate <= startDate) {
            revert InvalidPolicyPeriod();
        }
        if (endDate <= block.timestamp) {
            revert PolicyAlreadyEnded();
        }
        if (termsHash == bytes32(0)) {
            revert ZeroTermsHash();
        }

        id = ++_policyCount;
        _policies[id] = PolicyRecord({
            id: uint128(id),
            coverageAmount: uint128(coverageAmount),
            holder: holder,
            policyType: policyType,
            status: PolicyStatus.Active,
            startDate: uint40(startDate),
            endDate: uint40(endDate),
            coverageUsed: 0,
            premium: uint128(premium),
            termsHash: termsHash,
            issuer: msg.sender,
            issuedAt: uint40(block.timestamp)
        });
        _holderPolicyIds[holder].push(id);

        emit PolicyIssued(id, holder, msg.sender, policyType, coverageAmount, termsHash);
    }

    /// @notice Suspends an active policy.
    /// @param id The policy id.
    function suspendPolicy(uint256 id) external override {
        PolicyRecord storage policy = _getPolicy(id);
        _requireIssuerOrAdmin(policy);
        if (policy.status != PolicyStatus.Active) {
            revert InvalidStatusTransition(policy.status, PolicyStatus.Pending);
        }

        PolicyStatus oldStatus = policy.status;
        policy.status = PolicyStatus.Pending;
        emit PolicyStatusChanged(id, oldStatus, PolicyStatus.Pending, msg.sender);
    }

    /// @notice Reactivates a suspended policy before its end date.
    /// @param id The policy id.
    function reactivatePolicy(uint256 id) external override {
        PolicyRecord storage policy = _getPolicy(id);
        _requireIssuerOrAdmin(policy);
        if (policy.status != PolicyStatus.Pending) {
            revert InvalidStatusTransition(policy.status, PolicyStatus.Active);
        }
        if (block.timestamp >= policy.endDate) {
            revert PolicyEnded(id);
        }

        PolicyStatus oldStatus = policy.status;
        policy.status = PolicyStatus.Active;
        emit PolicyStatusChanged(id, oldStatus, PolicyStatus.Active, msg.sender);
    }

    /// @notice Cancels a policy, making it terminal.
    /// @param id The policy id.
    function cancelPolicy(uint256 id) external override {
        PolicyRecord storage policy = _getPolicy(id);
        _requireIssuerOrAdmin(policy);
        if (
            policy.status == PolicyStatus.Lapsed ||
            policy.status == PolicyStatus.Expired
        ) {
            revert InvalidStatusTransition(policy.status, PolicyStatus.Lapsed);
        }

        PolicyStatus oldStatus = policy.status;
        policy.status = PolicyStatus.Lapsed;
        emit PolicyStatusChanged(id, oldStatus, PolicyStatus.Lapsed, msg.sender);
    }

    /// @notice Marks a past-due active or suspended policy as expired.
    /// @param id The policy id.
    function markExpired(uint256 id) external override {
        PolicyRecord storage policy = _getPolicy(id);
        if (block.timestamp <= policy.endDate) {
            revert PolicyNotExpired(id);
        }
        if (
            policy.status != PolicyStatus.Active &&
            policy.status != PolicyStatus.Pending
        ) {
            revert InvalidStatusTransition(policy.status, PolicyStatus.Expired);
        }

        PolicyStatus oldStatus = policy.status;
        policy.status = PolicyStatus.Expired;
        emit PolicyStatusChanged(id, oldStatus, PolicyStatus.Expired, msg.sender);
    }

    /// @notice Checks whether a policy is active within its period.
    /// @param id The policy id.
    /// @return True when the policy is active and within [startDate, endDate].
    function isActive(uint256 id) external view override returns (bool) {
        return _isActive(_getPolicy(id));
    }

    /// @notice Returns the unconsumed coverage of a policy.
    /// @param id The policy id.
    /// @return The remaining coverage amount.
    function remainingCoverage(
        uint256 id
    ) external view override returns (uint256) {
        PolicyRecord storage policy = _getPolicy(id);
        return policy.coverageAmount - policy.coverageUsed;
    }

    /// @notice Sets the claim registry allowed to consume coverage.
    /// @param newClaimRegistry The new claim registry address.
    function setClaimRegistry(
        address newClaimRegistry
    ) external override {
        if (!roleManager.isAdmin(msg.sender)) {
            revert CallerNotAdmin();
        }

        address oldClaimRegistry = claimRegistry;
        claimRegistry = newClaimRegistry;
        emit ClaimRegistrySet(oldClaimRegistry, newClaimRegistry);
    }

    /// @notice Consumes coverage after approval by the claim registry.
    /// @param id The policy id.
    /// @param amount The amount to consume.
    /// @param claimSubmittedAt Timestamp when the claim was submitted.
    function consumeCoverage(
        uint256 id,
        uint256 amount,
        uint256 claimSubmittedAt
    ) external override {
        if (msg.sender != claimRegistry) {
            revert CallerNotClaimRegistry();
        }
        PolicyRecord storage policy = _getPolicy(id);
        if (
            policy.status == PolicyStatus.Pending ||
            policy.status == PolicyStatus.Lapsed
        ) {
            revert PolicyNotConsumable(id, policy.status);
        }
        if (
            claimSubmittedAt < policy.startDate ||
            claimSubmittedAt > policy.endDate
        ) {
            revert ClaimSubmissionOutsidePolicyPeriod(id, claimSubmittedAt);
        }
        uint128 used = policy.coverageUsed;
        uint256 remaining = policy.coverageAmount - used;
        if (amount > remaining) {
            revert CoverageExceeded(id, amount, remaining);
        }

        used += uint128(amount);
        policy.coverageUsed = used;
        emit CoverageConsumed(id, amount, policy.coverageAmount - used);
    }

    /// @notice Returns a policy by id.
    /// @param id The policy id.
    /// @return The stored policy record.
    function getPolicy(
        uint256 id
    ) external view override returns (Policy memory) {
        return _toPolicy(_getPolicy(id));
    }

    /// @notice Returns the number of policies issued.
    /// @return The latest policy id.
    function policyCount() external view override returns (uint256) {
        return _policyCount;
    }

    /// @notice Returns policy ids held by an address with bounded pagination.
    /// @param holder The policy holder address.
    /// @param offset The index in the holder's policy list to start from.
    /// @param limit The maximum number of ids to return.
    /// @return A page of policy ids.
    function policiesOfHolder(
        address holder,
        uint256 offset,
        uint256 limit
    ) external view override returns (uint256[] memory) {
        uint256[] storage ids = _holderPolicyIds[holder];
        uint256 length = ids.length;
        if (offset >= length) {
            return new uint256[](0);
        }
        if (limit == 0) {
            return new uint256[](0);
        }

        uint256 pageLimit = limit > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : limit;
        uint256 available = length - offset;
        if (pageLimit > available) {
            pageLimit = available;
        }

        uint256[] memory page = new uint256[](pageLimit);
        for (uint256 index = 0; index < pageLimit;) {
            page[index] = ids[offset + index];
            unchecked {
                ++index;
            }
        }
        return page;
    }

    /// @notice Returns a stored policy or reverts when the id is unknown.
    /// @param id The policy id.
    /// @return The stored policy reference.
    function _getPolicy(uint256 id) internal view returns (PolicyRecord storage) {
        if (id == 0 || id > _policyCount) {
            revert PolicyNotFound(id);
        }
        return _policies[id];
    }

    /// @notice Checks whether a caller may change a policy status.
    /// @param policy The policy being changed.
    function _requireIssuerOrAdmin(PolicyRecord storage policy) internal view {
        if (msg.sender != policy.issuer && !roleManager.isAdmin(msg.sender)) {
            revert CallerNotIssuerOrAdmin();
        }
    }

    /// @notice Checks status and timestamps for active coverage.
    /// @param policy The policy being checked.
    /// @return True when the policy is active within its period.
    function _isActive(PolicyRecord storage policy) internal view returns (bool) {
        if (policy.status != PolicyStatus.Active) {
            return false;
        }
        if (block.timestamp < policy.startDate) {
            return false;
        }
        if (block.timestamp > policy.endDate) {
            return false;
        }
        return true;
    }

    function _toPolicy(PolicyRecord storage policy) internal view returns (Policy memory) {
        return Policy({
            id: policy.id,
            holder: policy.holder,
            policyType: policy.policyType,
            coverageAmount: policy.coverageAmount,
            coverageUsed: policy.coverageUsed,
            premium: policy.premium,
            startDate: policy.startDate,
            endDate: policy.endDate,
            status: policy.status,
            termsHash: policy.termsHash,
            issuer: policy.issuer,
            issuedAt: policy.issuedAt
        });
    }
}
