import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const toastMock = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));
const routerMock = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));

vi.mock("sonner", () => ({ toast: toastMock, Toaster: () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/customer/claims/new",
}));

import { ClaimWizard } from "@/components/claims/claim-wizard";
import { db, resetDb } from "@/lib/mock";
import { useSessionStore } from "@/store/session";
import type { User, Wallet } from "@/types";

function testUser(): User {
  return {
    id: "usr_001",
    name: "Amara Okafor",
    email: "amara@example.com",
    role: "customer",
    status: "active",
    walletAddress: "0xCustomerWallet",
    joinedAt: "2026-01-01T00:00:00.000Z",
    lastActiveAt: "2026-01-01T00:00:00.000Z",
  } as User;
}

function dropFiles(file: File) {
  const zone = screen.getByRole("button", { name: "Upload documents" });
  fireEvent.dragOver(zone);
  fireEvent.drop(zone, { dataTransfer: { files: [file] } });
}

async function reachDocumentStep(policyId: string) {
  const user = userEvent.setup();
  const view = render(<ClaimWizard policies={[db.policies.find((p) => p.id === policyId)!]} />);

  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Select a policy to continue")).toBeInTheDocument();

  const policy = db.policies.find((item) => item.id === policyId)!;
  await user.click(screen.getByRole("button", { name: new RegExp(policy.policyNumber) }));
  await user.click(screen.getByRole("button", { name: "Continue" }));

  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Select the incident date")).toBeInTheDocument();
  expect(screen.getByText("Enter the incident location")).toBeInTheDocument();
  expect(screen.getByText("Describe what happened in at least 15 characters")).toBeInTheDocument();
  expect(screen.getByText("Enter the claim amount")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Date of incident"), { target: { value: "2026-01-10" } });
  fireEvent.change(screen.getByLabelText(/Claimed amount/), { target: { value: "1250" } });
  await user.type(screen.getByLabelText("Location"), "St. Martin's Hospital, London");
  await user.type(
    screen.getByLabelText("What happened?"),
    "Covered equipment failed during the insured incident and was replaced.",
  );
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Drag & drop files here, or click to browse")).toBeInTheDocument();

  return { user, ...view };
}

describe("ClaimWizard validation", () => {
  beforeEach(() => {
    resetDb();
    useSessionStore.setState({
      wallet: {
        address: "0xCustomerWallet",
        chainId: 1,
        network: "Sepolia",
        balanceEth: 1,
        provider: "metamask",
        connectedAt: "2026-01-01T00:00:00.000Z",
      } satisfies Wallet,
      user: testUser(),
      role: "customer",
      isConnecting: false,
      hasHydrated: true,
    });
  });

  it("requires a policy and all incident fields before continuing", async () => {
    await reachDocumentStep("pol_001");
    expect(screen.queryByText("Select a policy to continue")).not.toBeInTheDocument();
  });

  it("requires at least one document before continuing", async () => {
    const { user } = await reachDocumentStep("pol_001");
    toastMock.error.mockClear();

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(toastMock.error).toHaveBeenCalledWith("Please attach at least one document");
    expect(screen.getByText("At least one document is required.")).toBeInTheDocument();
  });

  it("rejects unsupported and oversized files but accepts valid evidence", async () => {
    const { user, container } = await reachDocumentStep("pol_001");
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeTruthy();

    toastMock.error.mockClear();
    dropFiles(new File(["notes"], "notes.txt", { type: "text/plain" }));
    expect(toastMock.error).toHaveBeenCalledWith(
      "Some files were not added",
      expect.objectContaining({ description: expect.stringContaining("notes.txt") }),
    );
    expect(screen.queryByText("notes.txt")).not.toBeInTheDocument();

    toastMock.error.mockClear();
    const oversized = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.pdf", {
      type: "application/pdf",
    });
    dropFiles(oversized);
    expect(toastMock.error).toHaveBeenCalledWith(
      "Some files were not added",
      expect.objectContaining({ description: expect.stringContaining("10MB limit") }),
    );

    toastMock.success.mockClear();
    await user.upload(input, new File(["pdf"], "invoice.pdf", { type: "application/pdf" }));
    expect(await screen.findByText("invoice.pdf")).toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalled();
  });
});
