import "../styles/record-ownership.css";

export function RecordOwnershipCell({
  branchNames,
  branchName,
  addedBy,
  agencyWide = false,
  actorLabel = "Added by",
  fallbackActor = "Unknown",
}: {
  branchNames?: string[] | null;
  branchName?: string | null;
  addedBy?: string | null;
  agencyWide?: boolean;
  actorLabel?: string;
  fallbackActor?: string;
}) {
  const cleaned = [
    ...new Set((branchNames ?? []).map((item) => item.trim()).filter(Boolean)),
  ];
  const branches = cleaned.length
    ? cleaned
    : branchName?.trim()
      ? [branchName.trim()]
      : [agencyWide ? "Agency-wide" : "Branch unknown"];
  return (
    <div className="record-ownership-cell">
      <span className="record-ownership-branches" title={branches.join(", ")}>
        {branches.join(" · ")}
      </span>
      <small>
        {actorLabel} {addedBy?.trim() || fallbackActor}
      </small>
    </div>
  );
}
