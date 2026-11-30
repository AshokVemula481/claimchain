// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IRoleManager
/// @notice Read-only role checks shared by ClaimChain contracts.
interface IRoleManager {
    /// @notice Checks whether an account holds the default admin role.
    /// @param account The address to check.
    /// @return True when the account is an admin.
    function isAdmin(address account) external view returns (bool);

    /// @notice Checks whether an account holds the insurer role.
    /// @param account The address to check.
    /// @return True when the account is an insurer.
    function isInsurer(address account) external view returns (bool);

    /// @notice Checks whether an account holds the verifier role.
    /// @param account The address to check.
    /// @return True when the account is a verifier.
    function isVerifier(address account) external view returns (bool);
}
