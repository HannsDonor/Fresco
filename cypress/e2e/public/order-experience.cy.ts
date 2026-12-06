export {};

const token = "TRK-RECEIPT-QA";
const receivedAt = "2026-12-01T01:00:00.000Z";
const order = {
  order_reference: "FRC-RECEIPT-QA", tracking_token: token, order_status: "Pending",
  created_at: receivedAt, pickup_date: "2026-12-08", pickup_time: "10:30",
  fulfillment_method: "Pickup", payment_method: "Cash", total_amount: "120.50",
  load_type: "Medium", special_instructions: "Please use unscented detergent.",
  service: { name: "Wash & Fold", starting_price: "120.50" }, customer: { name: "Cypress Receipt Customer" },
  timeline: [{ status_id: 1, status: "Pending", note: "Request received by the shop.", updated_at: receivedAt }],
};

function respond(value = order) {
  cy.intercept("GET", `**/api/tracking/${value.tracking_token}`, { body: { success: true, order: value } }).as("receiptOrder");
}

function reducedMotion(value: boolean) {
  return cy.then(() => Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setEmulatedMedia",
    params: { features: value ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] },
  }));
}

function responsiveScreenshots(page: string, suffix = "") {
  [320, 375, 768, 1024, 1440].forEach((width) => {
    cy.viewport(width, 900);
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollWidth, `${page} width ${width}`).to.be.at.most(width);
      doc.querySelectorAll(".order-paper, .order-tracking-code, .order-tracking-heading, .order-summary-dialog[open]").forEach((element) => {
        const bounds = element.getBoundingClientRect();
        expect(bounds.left).to.be.at.least(0);
        expect(bounds.right).to.be.at.most(width);
        const clipped = [...element.querySelectorAll("h1, h2, h3, dt, dd, strong, button, a, .order-tracking-code")]
          .filter((child) => child.getBoundingClientRect().right > bounds.right + 1)
          .map((child) => child.textContent);
        expect(clipped, `${element.className} clipped content`).to.deep.equal([]);
        // Receipt-edge notches extend beyond the paper; check its actual content above.
        if (!element.classList.contains("order-paper")) {
          expect(element.scrollWidth, `${element.className} contents`).to.be.at.most(element.clientWidth + 1);
        }
      });
    });
    if (page === "tracking") {
      cy.get(".order-summary-dialog[open]").should(($dialog) => {
        const summary = $dialog[0].getBoundingClientRect();
        expect(summary.top).to.be.greaterThan(0);
        expect(summary.bottom).to.be.lessThan(900);
        expect(summary.left + summary.width / 2).to.be.closeTo($dialog[0].ownerDocument.documentElement.clientWidth / 2, 2);
      });
    }
  });
  reducedMotion(true);
  [375, 1200].forEach((width) => {
    cy.viewport(width, 900);
    cy.window().then((win) => win.scrollTo(0, 0));
    cy.window().its("scrollY").should("eq", 0);
    cy.screenshot(`${page}-receipt${suffix}-${width}`, { capture: "fullPage" });
  });
}

describe("Confirmation receipt and order tracking experience", () => {
  afterEach(() => reducedMotion(false));

  it("renders submitted data, copies the real ID with temporary feedback, and opens tracking", () => {
    respond();
    cy.visit(`/confirmation?token=${token}`, {
      onBeforeLoad(win) { cy.stub(win.navigator.clipboard, "writeText").as("copyTracking").resolves(); },
    });
    cy.wait("@receiptOrder");
    cy.get(".order-page").should(($page) => expect(getComputedStyle($page[0]).fontFamily).to.match(/poppins/i));
    cy.contains("h1", "Laundry Request Submitted!").should("be.visible");
    cy.contains("awaiting the shop's review").should("be.visible");
    cy.get(".order-status-badge").should("have.text", "Pending");
    cy.get(".order-receipt").should("contain", order.order_reference).and("contain", order.customer.name)
      .and("contain", order.service.name).and("contain", "Medium").and("contain", order.special_instructions)
      .and("contain", "December 8, 2026 at 10:30 AM").and("contain", "Pay in cash at the laundry shop.");
    cy.get(".order-amount-block").should("contain", "Estimated Total").and("contain", "₱120.50")
      .and("contain", "Final amount may be adjusted after weighing your laundry.");
    cy.get(".order-success-mark").should("have.css", "animation-name", "order-success-in");
    responsiveScreenshots("confirmation");
    cy.contains("button", "Copy Tracking ID").click();
    cy.get("@copyTracking").should("have.been.calledOnceWithExactly", token);
    cy.contains("button", "Copied!").should("be.visible");
    cy.contains("button", "Copy Tracking ID").should("be.visible");
    cy.contains("a", "Track My Order").click();
    cy.location("pathname").should("eq", `/track/${token}`);
    cy.contains("h1", "Pending").should("be.visible");
    cy.contains("a", "Back to Home").should("have.attr", "href", "/").click();
    cy.location("pathname").should("eq", "/");
  });

  it("never reports a denied clipboard request as copied", () => {
    respond();
    cy.visit(`/confirmation?token=${token}`, {
      onBeforeLoad(win) { cy.stub(win.navigator.clipboard, "writeText").as("copyTracking").rejects(new Error("Clipboard denied")); },
    });
    cy.wait("@receiptOrder");
    cy.contains("button", "Copy Tracking ID").click();
    cy.get("@copyTracking").should("have.been.calledOnce");
    cy.contains("button", "Copied!").should("not.exist");
  });

  it("shows no success mark while loading or when the order cannot be retrieved", () => {
    cy.intercept("GET", `**/api/tracking/${token}`, { delay: 600, statusCode: 404, body: { success: false } }).as("missing");
    cy.visit(`/confirmation?token=${token}`);
    cy.contains("Loading your booking...").should("be.visible");
    cy.get(".order-success-mark").should("not.exist");
    cy.wait("@missing");
    cy.contains("h1", "We couldn't find your booking").should("be.visible");
    cy.get(".order-success-mark").should("not.exist");
    cy.contains("a", "Track Your Laundry").click();
    cy.location("pathname").should("eq", "/tracking");
  });

  it("preserves the exact 30-second polling interval and animates only changed elements", () => {
    let poll = 0;
    let calls = 0;
    let initialCalls = 0;
    let header: HTMLElement;
    let entranceStart: Animation["startTime"] | undefined;
    cy.clock(Date.now(), ["setInterval", "clearInterval"]);
    cy.intercept("GET", `**/api/tracking/${token}`, (request) => {
      calls += 1;
      request.alias = `poll-${poll}`;
      if (poll === 3) { request.reply({ statusCode: 503, body: { success: false } }); return; }
      const status = poll === 0 ? "Pending" : poll < 4 ? "Accepted" : "In Progress";
      request.reply({ body: { success: true, order: { ...order, order_status: status, timeline: [
        ...order.timeline,
        ...(poll > 0 ? [{ status_id: 2, status: "Accepted", note: "Accepted by the shop.", updated_at: "2026-12-01T01:30:00.000Z" }] : []),
      ] } } });
    });

    function advancePoll(number: number, elapsed = 30_000) {
      cy.then(() => { poll = number; });
      cy.tick(elapsed);
      cy.wait(`@poll-${number}`);
    }

    cy.visit(`/track/${token}`);
    cy.wait("@poll-0");
    cy.contains("h1", "Pending").should("be.visible");
    cy.get(".order-tracking-heading").then(($heading) => {
      header = $heading[0]; entranceStart = header.getAnimations()[0]?.startTime;
      initialCalls = calls;
    });
    cy.tick(29_999);
    cy.then(() => expect(calls).to.eq(initialCalls));
    cy.contains("h1", "Pending").should("be.visible");
    advancePoll(1, 1);
    cy.contains("h1", "Accepted").should("be.visible");
    cy.get('.order-timeline [aria-current="step"]').should("contain", "Order Confirmed").and("contain", "Accepted by the shop.");
    cy.get('.order-timeline [data-filled="true"]').should("have.length", 1);
    cy.get(".order-stage-copy time").should("have.length", 2);
    cy.get(".order-tracking-heading").should(($heading) => {
      expect($heading[0]).to.equal(header);
      expect(header.getAnimations()[0]?.startTime).to.equal(entranceStart);
    });
    advancePoll(2);
    cy.contains("h1", "Accepted").should("be.visible");
    cy.get(".order-tracking-heading").should(($heading) => expect($heading[0]).to.equal(header));
    advancePoll(3);
    cy.contains("h1", "Accepted").should("be.visible");
    advancePoll(4);
    cy.contains("h1", "In Progress").should("be.visible");
    cy.get('.order-timeline [aria-current="step"]').should("contain", "Cleaning in Progress");
    cy.get('.order-timeline [data-filled="true"]').should("have.length", 2);
    cy.get(".order-current-status p").should("not.exist");
    cy.contains("This page updates automatically every 30 seconds.").should("not.exist");
    cy.get('[data-cy="tracking-view"]').should("not.contain", "rider").and("not.contain", "Ready for Delivery");
  });

  it("shows delivery and GCash information from the API without claiming a final amount", () => {
    respond({ ...order, fulfillment_method: "Pickup & Deliver", payment_method: "GCash", order_status: "Ready for Delivery" });
    cy.visit(`/track/${token}`); cy.wait("@receiptOrder");
    cy.contains("h1", "Ready for Delivery").should("be.visible");
    cy.get(".order-summary-dialog").should("not.be.visible");
    cy.contains("button", "Show order summary").click();
    cy.get(".order-receipt").should("contain", "Pickup & Deliver").and("contain", "Send payment via GCash");
    cy.get(".order-timeline").should("contain", "Delivered").and("not.contain", "Ready for Pickup");
    cy.get('.order-timeline [aria-current="step"]').should("contain", "Ready for Delivery");
    cy.get(".order-amount-block").should("contain", "Order Total").and("contain", "₱120.50").and("not.contain", "Final Total");
    responsiveScreenshots("tracking");
    cy.get('button[aria-label="Close order summary"]').click();
    cy.get(".order-summary-dialog").should("not.be.visible");
    cy.visit(`/confirmation?token=${token}`); cy.wait("@receiptOrder");
    cy.get(".order-status-badge").should("have.text", "Ready for Delivery");
    cy.contains("awaiting the shop's review").should("not.exist");
  });

  ["Cancelled", "Rejected"].forEach((status) => {
    it(`shows the actual ${status.toLowerCase()} record without marking later stages as current`, () => {
      const stoppedToken = `${token}-${status.toUpperCase()}`;
      respond({ ...order, tracking_token: stoppedToken, order_status: status, timeline: [...order.timeline,
        { status_id: 2, status, note: "Please contact the shop about this request.", updated_at: "2026-12-01T02:00:00.000Z" },
      ] });
      cy.visit(`/track/${stoppedToken}`); cy.wait("@receiptOrder");
      cy.contains("h1", status).should("be.visible");
      cy.get(".order-current-status").should("have.attr", "data-tone", "danger");
      cy.get('.order-timeline [aria-current="step"]').should("not.exist");
      cy.get('.order-timeline [data-state="complete"]').should("have.length", 1);
      cy.get(".order-stopped-note").should("contain", "Please contact the shop about this request.");
      cy.get(".order-stopped-note time").should("have.attr", "datetime", "2026-12-01T02:00:00.000Z");
    });
  });

  it("keeps both pages responsive and honors reduced motion with unusually long order details", () => {
    const longToken = `TRK-${"A".repeat(80)}`;
    respond({ ...order, tracking_token: longToken, order_reference: `FRC-${"B".repeat(60)}`,
      customer: { name: "Cypress VeryLongCustomerName".repeat(4) }, special_instructions: "HandleWithCare".repeat(24), order_status: "In Progress" });
    cy.visit(`/confirmation?token=${longToken}`); cy.wait("@receiptOrder");
    responsiveScreenshots("confirmation", "-long");
    cy.get(".order-enter, .order-success-mark").should("have.css", "animation-name", "none");
    cy.visit(`/track/${longToken}`); cy.wait("@receiptOrder");
    cy.get(".order-page").should(($page) => expect(getComputedStyle($page[0]).fontFamily).to.match(/poppins/i));
    cy.contains("button", "Show order summary").click();
    responsiveScreenshots("tracking", "-long");
    cy.get(".order-enter").should("have.css", "animation-name", "none");
    cy.get('.order-timeline [aria-current="step"] .order-stage-marker').should("have.css", "animation-name", "none");
  });
});
