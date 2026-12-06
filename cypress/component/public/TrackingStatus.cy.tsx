import OrderTracking from "@/components/OrderTracking";

const trackedOrder = {
  order_reference: "FRC-0001",
  tracking_token: "TRK-ABC123",
  order_status: "In Progress",
  total_amount: "120.00",
  created_at: "2026-11-01T09:00:00.000Z",
  service: { name: "Wash and Fold", starting_price: "80.00" },
  load_type: "Medium",
  fulfillment_method: "Pickup",
  payment_method: "Cash",
  special_instructions: null,
  pickup_date: "2026-11-06",
  pickup_time: "10:00:00",
  customer: { name: "Maria Santos" },
  timeline: [
    { status_id: 1, status: "Pending", note: "Laundry request submitted by customer.", updated_at: "2026-11-01T09:00:00.000Z" },
    { status_id: 2, status: "Accepted", note: "Please bring your laundry to the side entrance.", updated_at: "2026-11-01T09:30:00.000Z" },
  ],
};

describe("OrderTracking", () => {
  it("renders the order status and its timeline", () => {
    cy.intercept("GET", "/api/tracking/TRK-ABC123", {
      body: { success: true, order: trackedOrder },
    }).as("tracking");
    cy.mount(<OrderTracking token="TRK-ABC123" />);

    cy.wait("@tracking");
    cy.contains("FRC-0001").should("be.visible");
    cy.contains("In Progress").should("be.visible");
    cy.contains("Cleaning in Progress").should("be.visible");
    cy.contains("Request Received").should("be.visible");
    cy.contains("Please bring your laundry to the side entrance.").should("be.visible");
    cy.contains("Laundry request submitted by customer.").should("not.exist");
    cy.get(".order-current-status p").should("not.exist");
  });

  it("opens the order summary in a modal and closes it with the X button", () => {
    cy.intercept("GET", "/api/tracking/TRK-ABC123", {
      body: { success: true, order: { ...trackedOrder, order_status: "Completed" } },
    }).as("tracking");
    cy.mount(<OrderTracking token="TRK-ABC123" />);

    cy.wait("@tracking");
    cy.contains("h1", "Completed").should("be.visible");
    cy.contains("You've collected your laundry.").should("not.exist");
    cy.get("#tracking-order-summary").should("not.be.visible");
    cy.contains("button", "Show order summary").should("have.attr", "aria-haspopup", "dialog").click();
    cy.get("#tracking-order-summary[open]").should("be.visible").and("contain", "Maria Santos").and("contain", "₱120");
    cy.focused().should("have.attr", "aria-label", "Close order summary");

    cy.viewport(320, 480);
    cy.get("#tracking-order-summary[open]").should($dialog => {
      const bounds = $dialog[0].getBoundingClientRect();
      expect(bounds.left).to.be.greaterThan(0);
      expect(bounds.right).to.be.lessThan(320);
      expect(bounds.bottom).to.be.lessThan(480);
    });
    cy.get("#tracking-order-summary[open]").scrollTo("bottom");
    cy.get('button[aria-label="Close order summary"]').should("be.visible").click();
    cy.get("#tracking-order-summary").should("not.be.visible");
    cy.focused().should("contain.text", "Show order summary");
  });

  it("shows the shop's cancellation note and timestamp under the timeline", () => {
    const stoppedAt = "2026-11-01T10:00:00.000Z";
    cy.intercept("GET", "/api/tracking/TRK-ABC123", {
      body: {
        success: true,
        order: {
          ...trackedOrder,
          order_status: "Cancelled",
          timeline: [...trackedOrder.timeline, {
            status_id: 3, status: "Cancelled", note: "Please contact the shop.", updated_at: stoppedAt,
          }],
        },
      },
    }).as("tracking");
    cy.mount(<OrderTracking token="TRK-ABC123" />);

    cy.wait("@tracking");
    cy.contains("h1", "Cancelled").should("be.visible");
    cy.get(".order-stopped-note").should("contain", "Please contact the shop.").and("not.contain", "Cancelled");
    cy.get(".order-stopped-note time").should("have.attr", "datetime", stoppedAt);
    cy.get('.order-timeline [aria-current="step"]').should("not.exist");
  });

  it("shows a not-found message when the tracking token has no order", () => {
    cy.intercept("GET", "/api/tracking/TRK-MISSING", {
      statusCode: 404,
      body: { success: false },
    }).as("tracking");
    cy.mount(<OrderTracking token="TRK-MISSING" />);

    cy.wait("@tracking");
    cy.contains("h1", "Order not found").should("be.visible");
  });
});
