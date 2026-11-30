// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AccessControlEnumerable} from "@openzeppelin/contracts/access/extensions/AccessControlEnumerable.sol";
import {IRoleManager} from "./IRoleManager.sol";

/// @title RoleManager
/// @notice Manages the ClaimChain admin, insurer and verifier roles.
/// @dev Grant a successor before the last DEFAULT_ADMIN_ROLE holder renounces: once the final admin renounces, no account can grant roles again and the role configuration is permanently frozen.
contract RoleManager is AccessControlEnumerable, IRoleManager {
    /// @notice The role held by insurers.
    bytes32 public constant INSURER_ROLE = keccak256("INSURER_ROLE");

    /// @notice The role held by verifiers.
    bytes32 public constant VERIFIER_ROLE = keccak256("VERIFIER_ROLE");

    /// @notice Reverted when the initial admin is the zero address.
    error AdminCannotBeZero();

    /// @notice Creates the role manager and grants the default admin role.
    /// @param initialAdmin The account that receives DEFAULT_ADMIN_ROLE.
    constructor(address initialAdmin) {
        if (initialAdmin == address(0)) {
            revert AdminCannotBeZero();
        }
        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
    }

    /// @notice Checks whether an account is an admin.
    /// @param account The address to check.
    /// @return True when the account holds DEFAULT_ADMIN_ROLE.
    function isAdmin(address account) public view override returns (bool) {
        return hasRole(DEFAULT_ADMIN_ROLE, account);
    }

    /// @notice Checks whether an account is an insurer.
    /// @param account The address to check.
    /// @return True when the account holds INSURER_ROLE.
    function isInsurer(address account) public view override returns (bool) {
        return hasRole(INSURER_ROLE, account);
    }

    /// @notice Checks whether an account is a verifier.
    /// @param account The address to check.
    /// @return True when the account holds VERIFIER_ROLE.
    function isVerifier(address account) public view override returns (bool) {
        return hasRole(VERIFIER_ROLE, account);
    }
}
