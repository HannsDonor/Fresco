import TrackLookup from "@/components/TrackLookup";
import { TRACKING_TOKEN_STORAGE_KEY } from "@/lib/constants";

describe("TrackLookup submission feedback", () => {
  it("retains empty validation and shows an accessible loading state during navigation", () => {
    cy.window().then((win) => win.localStorage.removeItem(TRACKING_TOKEN_STORAGE_KEY));
    const push = cy.stub().as("openOrder");
    cy.mount(<TrackLookup />, { router: { push } });
    cy.get('[data-cy="tracking-form"][data-ready="true"]').should("be.visible");
    cy.get('[data-cy="tracking-input"]').type("   {enter}");
    cy.get("@openOrder").should("not.have.been.called");
    cy.get('[role="alert"]').should("contain", "Please enter your tracking ID.");
    cy.get('[data-cy="tracking-input"]').should("have.attr", "aria-invalid", "true");
    cy.get('[data-cy="tracking-input"]').clear().type("qa123{enter}");
    cy.get("@openOrder").should("have.been.calledOnceWithExactly", "/track/TRK-QA123");
    cy.window().then((win) => expect(win.localStorage.getItem(TRACKING_TOKEN_STORAGE_KEY)).to.eq("TRK-QA123"));
    cy.get('[role="alert"]').should("not.exist");
    cy.get('[data-cy="tracking-submit"]').should("be.disabled").and("have.attr", "aria-busy", "true").and("contain", "Opening your order...");
    cy.get(".lookup-loader").should("be.visible").and("have.attr", "aria-hidden", "true");
    cy.get('[data-cy="tracking-form"]').should("have.attr", "aria-busy", "true");
  });
});
