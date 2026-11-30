"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw, Save, Settings2 } from "lucide-react";
import { toast } from "sonner";
import type { PlatformSettings } from "@/types";
import { APP_CONFIG } from "@/lib/constants";
import { resetDb } from "@/lib/mock";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export default function AdminSettingsPage() {
  const { disconnect } = useSessionStore();
  const { settings, saveSettings } = useUIStore();
  const [draft, setDraft] = useState<PlatformSettings>(settings);

  const set = <K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const handleSave = () => {
    const high = Number(draft.fraudHighThreshold);
    const medium = Number(draft.fraudMediumThreshold);
    const confidence = Number(draft.defaultVerifierConfidence);
    if (![high, medium, confidence].every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) {
      toast.error("Invalid settings", {
        description: "Thresholds and confidence must be numbers between 0 and 100.",
      });
      return;
    }
    if (medium >= high) {
      toast.error("Invalid thresholds", {
        description: "The medium-risk threshold must be lower than the high-risk threshold.",
      });
      return;
    }
    saveSettings(draft);
    toast.success("Settings saved", {
      description: "Stored locally in this browser and applied across the demo.",
    });
  };

  const handleResetDemoData = () => {
    resetDb();
    toast.success("Demo data reset", {
      description: "Seed claims, policies, payouts, notifications and audit events restored.",
    });
  };

  const handleResetSession = () => {
    disconnect();
    toast.info("Session cleared", { description: "You can reconnect with a different role." });
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Platform settings"
        description="Network defaults, risk thresholds and platform behaviour."
        actions={
          <Button variant="gradient" onClick={handleSave}>
            <Save />
            Save changes
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-muted-foreground" />
              Network
            </CardTitle>
            <CardDescription>
              Demo network fixed in <code className="font-mono text-xs">lib/constants.ts</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <NetworkField id="chain-name" label="Chain name" value={APP_CONFIG.chainName} />
            <NetworkField id="chain-id" label="Chain ID" value={String(APP_CONFIG.chainId)} />
            <NetworkField id="rpc-url" label="RPC URL" value={APP_CONFIG.rpcUrl} wide />
            <NetworkField
              id="explorer"
              label="Explorer base URL"
              value={APP_CONFIG.explorerBaseUrl}
            />
            <NetworkField
              id="native-currency"
              label="Native currency"
              value={APP_CONFIG.nativeCurrency}
            />
            <NetworkField
              id="contract-address"
              label="Claim registry contract"
              value={APP_CONFIG.contractAddress}
              wide
              mono
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Verification thresholds</CardTitle>
              <CardDescription>
                Risk classification cut-offs used across the platform.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="fraud-high">High risk ≥</Label>
                <Input
                  id="fraud-high"
                  type="number"
                  min={0}
                  max={100}
                  value={draft.fraudHighThreshold}
                  onChange={(e) => set("fraudHighThreshold", Number(e.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fraud-medium">Medium risk ≥</Label>
                <Input
                  id="fraud-medium"
                  type="number"
                  min={0}
                  max={100}
                  value={draft.fraudMediumThreshold}
                  onChange={(e) => set("fraudMediumThreshold", Number(e.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confidence">Default confidence %</Label>
                <Input
                  id="confidence"
                  type="number"
                  min={0}
                  max={100}
                  value={draft.defaultVerifierConfidence}
                  onChange={(e) => set("defaultVerifierConfidence", Number(e.target.value))}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Platform behaviour</CardTitle>
              <CardDescription>Toggles that change how the demo behaves.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <SettingToggle
                id="notify-customers"
                label="Notify customers on state changes"
                description="Emails and in-app notifications for status updates."
                checked={draft.autoNotifyCustomers}
                onChange={(v) => set("autoNotifyCustomers", v)}
              />
              <SettingToggle
                id="strict-docs"
                label="Strict document verification"
                description="Require every claim document to be verified before verification."
                checked={draft.strictDocumentVerification}
                onChange={(v) => set("strictDocumentVerification", v)}
              />
              <SettingToggle
                id="public-analytics"
                label="Public analytics dashboard"
                description="Expose aggregated platform statistics publicly."
                checked={draft.publicAnalytics}
                onChange={(v) => set("publicAnalytics", v)}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="border-destructive/25">
        <CardHeader>
          <CardTitle className="text-destructive">Demo data &amp; session</CardTitle>
          <CardDescription>
            Restore seeded demo records, or clear your local session and demo wallet.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={handleResetDemoData}>
            <RotateCcw />
            Reset demo data
          </Button>
          <Button variant="outline" onClick={handleResetSession}>
            <CheckCircle2 />
            Clear local session
          </Button>
        </CardContent>
      </Card>
    </PageTransition>
  );
}

function NetworkField({
  id,
  label,
  value,
  wide,
  mono,
}: {
  id: string;
  label: string;
  value: string;
  wide?: boolean;
  mono?: boolean;
}) {
  return (
    <div className={`space-y-2${wide ? " sm:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} readOnly className={mono ? "font-mono text-xs" : undefined} />
    </div>
  );
}

function SettingToggle({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
