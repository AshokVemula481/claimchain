import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  ClaimStatusBadge,
  FraudRiskBadge,
  PolicyStatusBadge,
  VerifiedOnChainBadge,
} from "@/components/common/status-badge";
import { DEFAULT_SETTINGS, useUIStore } from "@/store/ui";

describe("StatusBadge", () => {
  beforeEach(() => {
    useUIStore.getState().saveSettings(DEFAULT_SETTINGS);
  });

  it("renders claim status labels and descriptions", () => {
    const { rerender } = render(<ClaimStatusBadge status="under_verification" />);
    expect(screen.getByTitle("A verifier is reviewing the submitted evidence.")).toHaveTextContent(
      "Under Verification",
    );

    rerender(<ClaimStatusBadge status="paid" showIcon={false} />);
    expect(screen.getByTitle("Settlement transferred to the policyholder.")).toHaveTextContent(
      "Paid",
    );
  });

  it("renders policy and on-chain badges", () => {
    render(
      <>
        <PolicyStatusBadge status="active" />
        <VerifiedOnChainBadge />
      </>,
    );
    expect(screen.getByTitle("Policy is in force.")).toHaveTextContent("Active");
    expect(screen.getByText("Verified on-chain")).toBeInTheDocument();
  });

  it("uses configured fraud thresholds", () => {
    useUIStore.getState().saveSettings({
      ...DEFAULT_SETTINGS,
      fraudHighThreshold: 60,
      fraudMediumThreshold: 35,
    });
    const { rerender } = render(<FraudRiskBadge score={72} />);
    expect(screen.getByText("High risk · 72")).toBeInTheDocument();

    rerender(<FraudRiskBadge score={40} />);
    expect(screen.getByText("Medium risk · 40")).toBeInTheDocument();

    rerender(<FraudRiskBadge score={12} />);
    expect(screen.getByText("Low risk · 12")).toBeInTheDocument();
  });
});
