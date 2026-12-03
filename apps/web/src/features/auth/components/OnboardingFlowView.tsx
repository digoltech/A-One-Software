"use client";

import { useState } from "react";
import { AgencySetupView, type AgencySetupDraft } from "./AgencySetupView";
import { FirstBranchView } from "./FirstBranchView";

export function OnboardingFlowView() {
  const [step, setStep] = useState<"agency" | "branch">("agency");
  const [agency, setAgency] = useState<AgencySetupDraft>({
    agencyName: "",
    gstNumber: "",
    primaryCity: "",
    agencyCity: "",
    agencyState: "",
    agencyAddress: "",
    logoFile: null,
  });

  if (step === "branch") {
    return <FirstBranchView agency={agency} onBack={() => setStep("agency")} />;
  }

  return (
    <AgencySetupView
      value={agency}
      onNext={(nextAgency) => {
        setAgency(nextAgency);
        setStep("branch");
      }}
    />
  );
}
