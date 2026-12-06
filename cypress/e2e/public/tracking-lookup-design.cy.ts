export {};

const storageKey = "frescoTrackingToken";
const token = "TRK-LOOKUPQA";

function reducedMotion(value: boolean) {
  return cy.then(() => Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setEmulatedMedia",
    params: { features: value ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] },
  }));
}

function visitLookup(saved = "") {
  cy.visit("/tracking", {
    onBeforeLoad(win) {
      win.localStorage.removeItem(storageKey);
      if (saved) win.localStorage.setItem(storageKey, saved);
    },
  });
  cy.get('[data-cy="tracking-form"][data-ready="true"]').should("be.visible");
}

function checkResponsive(name: string) {
  [320, 375, 768, 1024, 1440].forEach((width) => {
    cy.viewport(width, 900);
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollWidth, `${name} at ${width}px`).to.be.at.most(width);
      doc.querySelectorAll(".lookup-panel, .lookup-history, .lookup-submit, .lookup-input").forEach((element) => {
        const rect = element.getBoundingClientRect();
        expect(rect.left).to.be.at.least(0);
        expect(rect.right).to.be.at.most(width);
        if (element.tagName !== "INPUT") expect(element.scrollWidth).to.be.at.most(element.clientWidth + 1);
      });
    });
  });
  reducedMotion(true);
  [375, 1200].forEach((width) => {
    cy.viewport(width, 900);
    cy.window().then((win) => win.scrollTo(0, 0));
    cy.window().its("scrollY").should("eq", 0);
    cy.screenshot(`tracking-lookup-${name}-${width}`, { capture: "fullPage" });
  });
}

describe("Track My Laundry search design", () => {
  afterEach(() => reducedMotion(false));

  it("matches FresCo branding, supports keyboard input and focus, and stays responsive", () => {
    visitLookup();
    cy.title().should("eq", "Track My Laundry | FresCo");
    cy.get(".tracking-lookup").should(($page) => expect(getComputedStyle($page[0]).fontFamily).to.match(/poppins/i));
    cy.contains("h1", "Track My Laundry").should("be.visible");
    cy.get(".lookup-radar-sweep").should("have.css", "animation-name", "lookup-scan").and("have.css", "animation-iteration-count", "2");
    cy.get(".lookup-history").should("not.exist");
    cy.get('[data-cy="tracking-submit"]').should("have.css", "background-color", "rgb(8, 126, 174)");
    cy.contains("label", "Tracking ID").click();
    cy.get('[data-cy="tracking-input"]').should("be.focused").and("have.css", "border-top-color", "rgb(8, 126, 174)");
    cy.get('[data-cy="tracking-input"]').type("{enter}");
    cy.get('[role="alert"]').should("contain", "Please enter your tracking ID.");
    cy.get('[data-cy="tracking-input"]').should("have.attr", "aria-describedby", "tracking-hint tracking-error");
    cy.location("pathname").should("eq", "/tracking");
    checkResponsive("empty-error");
    cy.viewport(844, 390);
    cy.get('[data-cy="tracking-submit"]').scrollIntoView().should("be.visible");
    cy.contains("a", "Back to Home").scrollIntoView().click();
    cy.location("pathname").should("eq", "/");
  });

  it("loads and follows the saved tracking ID and responds to storage updates", () => {
    visitLookup("trk-previousqa");
    cy.get('[data-cy="tracking-input"]').should("have.value", "TRK-PREVIOUSQA");
    cy.get(".lookup-history").should("contain", "View your last tracked order").and("have.attr", "href", "/track/TRK-PREVIOUSQA");
    cy.window().then((win) => {
      win.localStorage.setItem(storageKey, token);
      win.dispatchEvent(new StorageEvent("storage", { key: storageKey, newValue: token }));
    });
    cy.get('[data-cy="tracking-input"]').should("have.value", token);
    cy.get(".lookup-history").should("have.attr", "href", `/track/${token}`);
    checkResponsive("saved");
    cy.get(".lookup-history").focus().should("have.css", "outline-offset", "-4px");
    cy.intercept("GET", `**/api/tracking/${token}`, { body: { success: true, order: {
      order_reference: "FRC-LOOKUP-QA", tracking_token: token, order_status: "Pending",
      created_at: "2026-12-01T01:00:00.000Z", pickup_date: "2026-12-08", pickup_time: "10:00",
      fulfillment_method: "Pickup", payment_method: "Cash", total_amount: "120.00", load_type: "Small",
      service: { name: "Wash & Fold", starting_price: "120.00" }, customer: { name: "Cypress Lookup Customer" }, timeline: [],
    } } }).as("savedOrder");
    cy.get(".lookup-history").click();
    cy.location("pathname").should("eq", `/track/${token}`);
    cy.wait("@savedOrder");
    cy.contains("h1", "Pending").should("be.visible");
    cy.contains("FRC-LOOKUP-QA").should("be.visible");
  });

  it("retains normalization and the existing unavailable-order flow", () => {
    visitLookup();
    cy.intercept("GET", "**/api/tracking/TRK-NOTFOUNDQA", { statusCode: 404, body: { success: false } }).as("missingOrder");
    cy.get('[data-cy="tracking-input"]').type("  notfoundqa  ");
    cy.get('[data-cy="tracking-submit"]').click();
    cy.location("pathname").should("eq", "/track/TRK-NOTFOUNDQA");
    cy.wait("@missingOrder");
    cy.contains("h1", "Order not found").should("be.visible");
    cy.contains("a", "Track Another Order").click();
    cy.location("pathname").should("eq", "/tracking");
    cy.get(".lookup-history").should("have.attr", "href", "/track/TRK-NOTFOUNDQA");
    cy.get('a[aria-label="FresCo home"]').click();
    cy.location("pathname").should("eq", "/");
  });

  it("wraps long saved IDs and respects reduced motion", () => {
    visitLookup(`TRK-${"A".repeat(100)}`);
    reducedMotion(true);
    checkResponsive("long-id");
    cy.get(".lookup-panel, .lookup-radar-sweep").should("have.css", "animation-name", "none");
    cy.get('[data-cy="tracking-input"]').should("have.css", "transition-duration", "0s");
    cy.get(".lookup-history").should("have.css", "transition-duration", "0s");
    cy.window().then((win) => {
      win.localStorage.removeItem(storageKey);
      win.dispatchEvent(new StorageEvent("storage", { key: storageKey, newValue: null }));
    });
    cy.get(".lookup-history").should("not.exist");
    cy.get('[data-cy="tracking-input"]').should("have.value", "");
    cy.get('[data-cy="tracking-submit"]').click();
    cy.get('[role="alert"]').should("be.visible").and("have.css", "animation-name", "none");
  });
});
