import { getShopDate } from "../../src/lib/pickupSchedule";

describe("FresCo functional workflows", () => {
  let createdOrderId: number | undefined;

  afterEach(() => {
    const orderId = createdOrderId;
    createdOrderId = undefined;
    if (orderId) cy.task("cleanupTestBooking", orderId, { log: false });
  });

  it("takes a delivery booking from the landing page to payment and delivery tracking", () => {
    const pickupDate = getShopDate(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));
    const customerName = `Cypress Functional ${Date.now()}`;
    cy.intercept("POST", "/api/orders").as("createOrder");

    cy.visit("/");
    cy.get(".landing-hero").contains("a", "Book a Laundry Service").click();
    cy.get('[data-cy="booking-wizard"][data-ready="true"]').should("be.visible");
    cy.get('[data-cy="booking-name"]').type(customerName);
    cy.get('[data-cy="booking-phone"]').type("9171234567");
    cy.get('[data-cy="booking-address"]').type("123 Cypress Street, Nasugbu, Batangas");
    cy.get('[data-cy="booking-continue"]').click();
    cy.contains('[data-cy="service-option"]', "Cypress Test Service").click();
    cy.get('[data-cy="load-type-Medium"]').click();
    cy.get('[data-cy="booking-continue"]').click();
    cy.get('[data-cy="fulfillment-Pickup & Deliver"]').click();
    cy.get('[data-cy="payment-Cash"]').click();
    cy.get('[data-cy="pickup-date"]').type(pickupDate);
    cy.get('[data-cy="pickup-time-picker"] [aria-selected="true"]').should("be.visible");
    cy.get('[data-cy="booking-continue"]').click();
    cy.contains("dt", "Delivery Fee").siblings("dd").should("have.text", "₱25");
    cy.get(".booking-estimate strong").should("have.text", "₱75");
    cy.get('[data-cy="booking-submit"]').click();

    cy.wait("@createOrder").then(({ request, response }) => {
      const order = response?.body;
      createdOrderId = order?.order_id;
      expect(response?.statusCode).to.equal(201);
      expect(request.body).to.include({
        name: customerName,
        pickup_date: pickupDate,
        fulfillment_method: "Pickup & Deliver",
        requested_payment_method: "Cash",
      });
      expect(Number(order.total_amount)).to.equal(75);
      cy.contains("h1", "Laundry Request Submitted!").should("be.visible");
      cy.get(".booking-confirmation-details").should("contain", order.order_reference);

      cy.loginAsAdmin();
      cy.request("PATCH", `/api/admin/orders/${order.order_id}`, { order_status: "Accepted", allow_capacity_override: true });
      cy.request("PATCH", `/api/admin/orders/${order.order_id}`, { order_status: "In Progress" });
      cy.request("PATCH", `/api/admin/orders/${order.order_id}`, { order_status: "Ready for Delivery" });
      cy.visit("/admin");
      cy.get('[aria-labelledby="delivery-queue-heading"]').should("contain", order.order_reference);

      cy.visit("/admin/payments");
      cy.get('[data-cy="payments-search"]').type(order.order_reference);
      cy.intercept("PATCH", "/api/admin/payments/*").as("markPaid");
      cy.contains("tr", order.order_reference).contains("button", "Mark Paid").click();
      cy.get('[role="dialog"]').contains("button", "Confirm payment").click();
      cy.wait("@markPaid").its("response.statusCode").should("eq", 200);
      cy.contains("tr", order.order_reference).find('[data-status="Paid"]').should("be.visible");
      cy.intercept({ method: "GET", pathname: "/api/admin/payments/analytics" }).as("paymentAnalytics");
      cy.contains('[role="tab"]', /^Payments Overview$/).click();
      cy.wait("@paymentAnalytics").its("response.statusCode").should("eq", 200);
      cy.contains("h2", "Revenue Overview").should("be.visible");

      cy.request("PATCH", `/api/admin/orders/${order.order_id}`, { order_status: "Delivered" });
      cy.visit("/tracking");
      cy.get('[data-cy="tracking-form"][data-ready="true"]').should("be.visible");
      cy.get('[data-cy="tracking-input"]').clear().type(order.tracking_token);
      cy.get('[data-cy="tracking-submit"]').click();
      cy.location("pathname").should("eq", `/track/${order.tracking_token}`);
      cy.contains("h1", /^Delivered$/).should("be.visible");
      cy.contains("button", "Show order summary").click();
      cy.get("#tracking-order-summary[open]").should("contain", "₱75");
      cy.get('button[aria-label="Close order summary"]').click();
      cy.get("#tracking-order-summary").should("not.be.visible");
    });
  });

  it("rejects a pickup less than one hour away through the order API", () => {
    const soon = new Date(Date.now() + 15 * 60 * 1000);
    const pickupTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Manila",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(soon);

    cy.request("/api/services").then(({ body }) => {
      const service = body.services.find((item: { name: string }) => item.name === "Cypress Test Service");
      expect(service, "seeded service").to.be.an("object");
      cy.fixture("booking").then(booking => {
        cy.request({
          method: "POST",
          url: "/api/orders",
          failOnStatusCode: false,
          body: {
            ...booking,
            name: "Cypress Functional Lead Time",
            service_id: service.service_id,
            pickup_date: getShopDate(soon),
            pickup_time: pickupTime,
          },
        }).then(({ status, body: order }) => {
          createdOrderId = order.order_id;
          expect(status).to.equal(400);
          expect(order.error).to.contain("at least one hour");
        });
      });
    });
  });
});
