import Link from "next/link";

export function BranchCTA() {
  return (
    <section
      className="ops-cta ops-container branch-cta"
      aria-labelledby="branch-cta-title"
    >
      <div className="branch-cta-copy">
        <span className="ops-eyebrow">Get started</span>
        <h2 id="branch-cta-title">
          Give every branch
          <br />
          <em>one place to run it</em>
        </h2>
        <p>
          Create an agency account, add your branches and invite your staff.
        </p>
        <div className="ops-cta-actions">
          <Link className="ops-button ops-button-cream" href="/setup">
            Get Started
          </Link>
          <Link className="ops-button ops-button-ghost" href="/contact#contact-form">
            Contact sales
          </Link>
        </div>
      </div>
      <div className="branch-cta-sculpture" aria-hidden="true">
        <div className="branch-cta-orbit" />
        <span className="branch-cta-tile tile-routes">Routes</span>
        <span className="branch-cta-tile tile-bookings">Bookings</span>
        <div className="branch-cta-core">A-One</div>
        <span className="branch-cta-tile tile-branches">Branches</span>
        <span className="branch-cta-tile tile-finance">Finance</span>
      </div>
      <div className="branch-cta-bottom">
        <span>Single-tenant transport system</span>
        <Link href="/dashboard">Open Workspace</Link>
      </div>
    </section>
  );
}
