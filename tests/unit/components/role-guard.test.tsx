import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const routerMock = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const pathnameMock = vi.hoisted(() => ({ value: "/customer/dashboard" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock.value,
  useRouter: () => ({ replace: routerMock.replace, push: routerMock.push }),
}));

vi.mock("@/components/layout/sidebar", () => ({ Sidebar: () => <div>Sidebar</div> }));
vi.mock("@/components/layout/navbar", () => ({ Navbar: () => <div>Navbar</div> }));
vi.mock("@/components/layout/command-palette", () => ({ CommandPalette: () => null }));

import { AppShell } from "@/components/layout/app-shell";
import { useSessionStore } from "@/store/session";
import type { User } from "@/types";

const customer = {
  id: "usr_001",
  name: "Amara Okafor",
  email: "amara@example.com",
  role: "customer",
  walletAddress: "0xCustomerWallet",
  status: "active",
  joinedAt: "2026-01-01T00:00:00.000Z",
  lastActiveAt: "2026-01-01T00:00:00.000Z",
} as User;

function renderShell() {
  return render(
    <AppShell>
      <div>Dashboard content</div>
    </AppShell>,
  );
}

describe("AppShell role guard", () => {
  beforeEach(() => {
    pathnameMock.value = "/customer/dashboard";
    routerMock.replace.mockClear();
    useSessionStore.setState({
      wallet: null,
      user: null,
      role: "customer",
      isConnecting: false,
      hasHydrated: true,
    });
  });

  it("redirects unauthenticated users to connect", async () => {
    renderShell();
    expect(await screen.findByLabelText("Redirecting to connect")).toBeInTheDocument();
    expect(routerMock.replace).toHaveBeenCalledWith("/connect");
  });

  it("redirects users on the wrong role route to their own dashboard", async () => {
    pathnameMock.value = "/verifier/dashboard";
    useSessionStore.setState({ user: customer, role: "customer" });

    renderShell();

    expect(await screen.findByLabelText("Redirecting to your dashboard")).toBeInTheDocument();
    expect(routerMock.replace).toHaveBeenCalledWith("/customer/dashboard");
  });

  it("renders an authorized role route", async () => {
    useSessionStore.setState({ user: customer, role: "customer" });

    renderShell();

    expect(await screen.findByText("Dashboard content")).toBeInTheDocument();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });
});
