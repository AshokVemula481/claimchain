import { expect } from "chai";
import hre from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import type { RoleManager } from "../typechain-types";

const { ethers } = hre;

describe("RoleManager", function () {
  async function deployFixture() {
    const [admin, secondAdmin, insurer, verifier, outsider] =
      await ethers.getSigners();
    const roleManager = (await (
      await ethers.getContractFactory("RoleManager")
    ).deploy(admin.address)) as RoleManager;
    await roleManager.waitForDeployment();

    return {
      roleManager,
      admin,
      secondAdmin,
      insurer,
      verifier,
      outsider,
      adminRole: await roleManager.DEFAULT_ADMIN_ROLE(),
      insurerRole: await roleManager.INSURER_ROLE(),
      verifierRole: await roleManager.VERIFIER_ROLE(),
    };
  }

  it("deployment grants the default admin role to the initial admin", async function () {
    const { roleManager, admin, adminRole } = await loadFixture(deployFixture);

    expect(await roleManager.hasRole(adminRole, admin.address)).to.equal(true);
    expect(await roleManager.isAdmin(admin.address)).to.equal(true);
    expect(await roleManager.getRoleMemberCount(adminRole)).to.equal(1);
    expect(await roleManager.getRoleMember(adminRole, 0)).to.equal(
      admin.address,
    );
  });

  it("reverts when the initial admin is the zero address", async function () {
    const factory = await ethers.getContractFactory("RoleManager");
    const roleManagerRef = factory.attach(ethers.ZeroAddress) as RoleManager;

    await expect(factory.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      roleManagerRef,
      "AdminCannotBeZero",
    );
  });

  it("lets the admin grant insurer and verifier roles and emits RoleGranted", async function () {
    const { roleManager, admin, insurer, verifier, insurerRole, verifierRole } =
      await loadFixture(deployFixture);

    await expect(roleManager.grantRole(insurerRole, insurer.address))
      .to.emit(roleManager, "RoleGranted")
      .withArgs(insurerRole, insurer.address, admin.address);
    await expect(roleManager.grantRole(verifierRole, verifier.address))
      .to.emit(roleManager, "RoleGranted")
      .withArgs(verifierRole, verifier.address, admin.address);

    expect(await roleManager.isInsurer(insurer.address)).to.equal(true);
    expect(await roleManager.isVerifier(verifier.address)).to.equal(true);
  });

  it("lets the admin revoke roles and emits RoleRevoked", async function () {
    const { roleManager, admin, insurer, verifier, insurerRole, verifierRole } =
      await loadFixture(deployFixture);

    await roleManager.grantRole(insurerRole, insurer.address);
    await roleManager.grantRole(verifierRole, verifier.address);

    await expect(roleManager.revokeRole(insurerRole, insurer.address))
      .to.emit(roleManager, "RoleRevoked")
      .withArgs(insurerRole, insurer.address, admin.address);
    await expect(roleManager.revokeRole(verifierRole, verifier.address))
      .to.emit(roleManager, "RoleRevoked")
      .withArgs(verifierRole, verifier.address, admin.address);

    expect(await roleManager.isInsurer(insurer.address)).to.equal(false);
    expect(await roleManager.isVerifier(verifier.address)).to.equal(false);
  });

  it("prevents non-admins from granting or revoking roles", async function () {
    const {
      roleManager,
      insurer,
      verifier,
      outsider,
      adminRole,
      insurerRole,
      verifierRole,
    } = await loadFixture(deployFixture);

    await expect(
      roleManager.connect(outsider).grantRole(insurerRole, outsider.address),
    )
      .to.be.revertedWithCustomError(
        roleManager,
        "AccessControlUnauthorizedAccount",
      )
      .withArgs(outsider.address, adminRole);
    await expect(
      roleManager.connect(outsider).revokeRole(insurerRole, insurer.address),
    )
      .to.be.revertedWithCustomError(
        roleManager,
        "AccessControlUnauthorizedAccount",
      )
      .withArgs(outsider.address, adminRole);
    await expect(
      roleManager.connect(verifier).grantRole(verifierRole, verifier.address),
    )
      .to.be.revertedWithCustomError(
        roleManager,
        "AccessControlUnauthorizedAccount",
      )
      .withArgs(verifier.address, adminRole);

    expect(await roleManager.isInsurer(insurer.address)).to.equal(false);
    expect(await roleManager.isVerifier(verifier.address)).to.equal(false);
  });

  it("enumerates role members by count and list", async function () {
    const {
      roleManager,
      insurer,
      verifier,
      secondAdmin,
      insurerRole,
      verifierRole,
    } = await loadFixture(deployFixture);

    await roleManager.grantRole(insurerRole, insurer.address);
    await roleManager.grantRole(verifierRole, verifier.address);
    await roleManager.grantRole(verifierRole, secondAdmin.address);

    expect(await roleManager.getRoleMemberCount(insurerRole)).to.equal(1);
    expect(await roleManager.getRoleMember(insurerRole, 0)).to.equal(
      insurer.address,
    );

    const verifierCount = await roleManager.getRoleMemberCount(verifierRole);
    expect(verifierCount).to.equal(2);
    const verifierMembers = await Promise.all(
      Array.from({ length: Number(verifierCount) }, (_, index) =>
        roleManager.getRoleMember(verifierRole, index),
      ),
    );
    expect(verifierMembers).to.deep.equal([
      verifier.address,
      secondAdmin.address,
    ]);
  });

  it("lets an account renounce its own role", async function () {
    const { roleManager, insurer, insurerRole } = await loadFixture(
      deployFixture,
    );

    await roleManager.grantRole(insurerRole, insurer.address);
    await expect(
      roleManager.connect(insurer).renounceRole(insurerRole, insurer.address),
    )
      .to.emit(roleManager, "RoleRevoked")
      .withArgs(insurerRole, insurer.address, insurer.address);

    expect(await roleManager.isInsurer(insurer.address)).to.equal(false);
    expect(await roleManager.getRoleMemberCount(insurerRole)).to.equal(0);
  });

  it("lets an admin renounce admin access", async function () {
    const { roleManager, secondAdmin, adminRole } = await loadFixture(
      deployFixture,
    );

    await roleManager.grantRole(adminRole, secondAdmin.address);
    await roleManager
      .connect(secondAdmin)
      .renounceRole(adminRole, secondAdmin.address);

    expect(await roleManager.isAdmin(secondAdmin.address)).to.equal(false);
    expect(await roleManager.getRoleMemberCount(adminRole)).to.equal(1);
  });

  it("helper views return false for plain addresses and true for role holders", async function () {
    const {
      roleManager,
      admin,
      insurer,
      verifier,
      outsider,
      insurerRole,
      verifierRole,
    } = await loadFixture(deployFixture);

    await roleManager.grantRole(insurerRole, insurer.address);
    await roleManager.grantRole(verifierRole, verifier.address);

    expect(await roleManager.isAdmin(admin.address)).to.equal(true);
    expect(await roleManager.isInsurer(insurer.address)).to.equal(true);
    expect(await roleManager.isVerifier(verifier.address)).to.equal(true);
    expect(await roleManager.isAdmin(outsider.address)).to.equal(false);
    expect(await roleManager.isInsurer(outsider.address)).to.equal(false);
    expect(await roleManager.isVerifier(outsider.address)).to.equal(false);
  });

  it("removes access from an account after its role is revoked", async function () {
    const {
      roleManager,
      secondAdmin,
      insurer,
      outsider,
      adminRole,
      insurerRole,
      verifierRole,
    } = await loadFixture(deployFixture);

    await roleManager.grantRole(adminRole, secondAdmin.address);
    await roleManager
      .connect(secondAdmin)
      .grantRole(insurerRole, insurer.address);
    expect(await roleManager.isInsurer(insurer.address)).to.equal(true);

    await roleManager.revokeRole(adminRole, secondAdmin.address);
    await expect(
      roleManager
        .connect(secondAdmin)
        .grantRole(verifierRole, outsider.address),
    )
      .to.be.revertedWithCustomError(
        roleManager,
        "AccessControlUnauthorizedAccount",
      )
      .withArgs(secondAdmin.address, adminRole);

    await roleManager.revokeRole(insurerRole, insurer.address);
    expect(await roleManager.isInsurer(insurer.address)).to.equal(false);
  });
});
