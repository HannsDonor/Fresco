import { createdTestOrderIds } from "../../support/test-state";

const pickupCash = "Pay in cash at the laundry shop.";
const deliveryCash = "Pay the delivery rider in cash.";
const address = "123 Cypress Street, Nasugbu, Batangas";

function futureDate() {
  const date = new Date();
  date.setDate(date.getDate() + 3);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function currency(value: number) {
  return `₱${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

describe("Fulfillment and payment consistency", () => {
  for (const fulfillment of ["Pickup", "Pickup & Deliver"]) {
    for (const payment of ["Cash", "GCash"]) {
      it(`keeps ${fulfillment} / ${payment} consistent through booking, tracking, and admin`, () => {
        const delivery = fulfillment === "Pickup & Deliver";
        const expectedCash = delivery ? deliveryCash : pickupCash;
        const description = payment === "Cash" ? expectedCash : "Send payment via GCash";
        const readyStatus = delivery ? "Ready for Delivery" : "Ready for Pickup";
        const terminalStatus = delivery ? "Delivered" : "Completed";
        let expectedTotal: number;

        cy.intercept("GET", "/api/services").as("services");
        cy.intercept("GET", "/api/shop-information").as("shop");
        cy.intercept("POST", "/api/orders").as("createOrder");
        cy.visit("/book");
        cy.wait("@services").then(({ response }) => {
          const servicePrice = Number(response?.body.services[0].starting_price);
          expectedTotal = delivery ? Number((servicePrice + 25).toFixed(2)) : servicePrice;
        });
        cy.wait("@shop");
        cy.get('[data-cy="booking-wizard"][data-ready="true"]').should("be.visible");
        cy.get('[data-cy="booking-name"]').type(`Cypress Fulfillment ${Date.now()}`);
        cy.get('[data-cy="booking-phone"]').type("9171234567");
        cy.get('[data-cy="booking-address"]').type(address);
        cy.get('[data-cy="booking-continue"]').click();
        cy.get('[data-cy="service-option"]').first().click();
        cy.get('[data-cy="load-type-Medium"]').click();
        cy.get('[data-cy="booking-continue"]').click();
        cy.get('[data-cy="payment-Cash"]').click();

        [delivery ? "Pickup" : "Pickup & Deliver", fulfillment].forEach((method) => {
          const cashText = method === "Pickup" ? pickupCash : deliveryCash;
          cy.get(`[data-cy="fulfillment-${method}"]`).click();
          cy.get('[data-cy="payment-Cash"]').should("contain", cashText);
          cy.contains("Please prepare the exact amount in cash.").should("contain", cashText);
        });

        cy.get(`[data-cy="payment-${payment}"]`).click();
        if (payment === "GCash") {
          cy.get('img[alt="GCash QR code"]').should("be.visible");
          cy.contains("Based on the starting price.").should("be.visible");
          cy.then(() => cy.contains("Amount to send").parent().should("contain", currency(expectedTotal)));
          cy.get(`[data-cy="fulfillment-${delivery ? "Pickup" : "Pickup & Deliver"}"]`).click();
          cy.get(`[data-cy="fulfillment-${fulfillment}"]`).click();
          cy.get('[data-cy="payment-GCash"]').should("have.attr", "aria-pressed", "true");
          cy.get('img[alt="GCash QR code"]').should("be.visible");
          cy.contains(delivery ? "The rider or shop will confirm your payment." : "The shop will confirm your payment.").should("be.visible");
        }
        cy.get('[data-cy="pickup-date"]').type(futureDate());
        cy.get('[data-cy="pickup-time-picker"] [aria-selected="true"]').should("be.visible");
        cy.get('[data-cy="booking-continue"]').click();
        cy.contains("dt", /^Method$/).parent().should("contain", fulfillment);
        cy.contains("dt", /^Payment Method$/).parent().should("contain", payment).and("contain", description);
        cy.then(() => cy.get(".booking-estimate").should("contain", currency(expectedTotal)));

        // Revisit the step and toggle again to catch stale review or saved-form details.
        cy.contains("button", "Back").click();
        cy.get(`[data-cy="fulfillment-${delivery ? "Pickup" : "Pickup & Deliver"}"]`).click();
        cy.get(`[data-cy="fulfillment-${fulfillment}"]`).click();
        cy.reload();
        cy.get('[data-cy="booking-wizard"][data-ready="true"]').should("have.attr", "data-step", "3");
        cy.get(`[data-cy="fulfillment-${fulfillment}"]`).should("have.attr", "aria-pressed", "true");
        cy.get(`[data-cy="payment-${payment}"]`).should("have.attr", "aria-pressed", "true");
        cy.get('[data-cy="booking-continue"]').click();
        cy.contains("dt", /^Payment Method$/).parent().should("contain", description);
        cy.get('[data-cy="booking-submit"]').click();

        cy.wait("@createOrder").then(({ request, response }) => {
          if (response?.body.order_id) createdTestOrderIds.push(response.body.order_id);
          expect(response?.statusCode).to.eq(201);
          const order = response!.body;
          expect(request.body.fulfillment_method).to.eq(fulfillment);
          expect(request.body.requested_payment_method).to.eq(payment);
          expect(Number(order.total_amount)).to.eq(expectedTotal);
          cy.task("testBookingFulfillment", order.order_id).then((record) => {
            const stored = record as Record<string, unknown>;
            expect(stored.fulfillment_method).to.eq(fulfillment);
            expect(stored.requested_payment_method).to.eq(payment);
            expect(stored.delivery_address).to.eq(delivery ? address : null);
            expect(Number(stored.total_amount)).to.eq(expectedTotal);
          });
          cy.contains("h1", "Laundry Request Submitted!").should("be.visible");
          cy.get(".booking-confirmation-details").should("contain", fulfillment).and("contain", description).and("contain", currency(expectedTotal));
          cy.get(`a[href="/track/${order.tracking_token}"]`).click();
          cy.contains("button", "Show order summary").click();
          cy.get('[data-cy="tracking-view"][data-ready="true"]').should("contain", description).and("contain", fulfillment).and("contain", currency(expectedTotal));

          cy.loginAsAdmin();
          cy.request("PATCH", `/api/admin/orders/${order.order_id}`, { order_status: "Accepted", allow_capacity_override: true }).its("status").should("eq", 200);
          cy.visitAdminPage("/admin/orders");
          cy.get('[data-cy="orders-search"]').type(order.order_reference);
          cy.get('[data-cy="orders-table"]').contains(order.order_reference).click();
          cy.contains("h2", "Order Details").should("be.visible");
          cy.contains(description).scrollIntoView().should("be.visible");
          cy.contains("Deliver To").should(delivery ? "exist" : "not.exist");
          cy.contains("button", "Begin Processing").should("be.visible");
          cy.contains("button", `Mark ${terminalStatus}`).should("not.exist");
          cy.contains("button", `Mark ${delivery ? "Completed" : "Delivered"}`).should("not.exist");

          const incompatibleStatuses = delivery ? ["Ready for Pickup", "Completed"] : ["Ready for Delivery", "Delivered"];
          incompatibleStatuses.forEach((status) => {
            cy.request({ method: "PATCH", url: `/api/admin/orders/${order.order_id}`, failOnStatusCode: false, body: { order_status: status } })
              .its("status").should("eq", 400);
          });
          cy.request(`/api/admin/orders/${order.order_id}`).then(({ body }) => {
            expect(body.order.order_status).to.eq("Accepted");
            expect(body.order.requested_payment_method).to.eq(payment);
            expect(body.order.payment_method).to.eq(payment);
            expect(Number(body.order.total_amount)).to.eq(expectedTotal);
            expect(Number(body.order.payments[0].amount)).to.eq(expectedTotal);
            const recordedStatuses = body.order.timeline.map((entry: { status: string }) => entry.status);
            incompatibleStatuses.forEach((status) => expect(recordedStatuses).not.to.include(status));
          });

          ["In Progress", readyStatus, terminalStatus].forEach((status) => {
            cy.request("PATCH", `/api/admin/orders/${order.order_id}`, { order_status: status }).its("status").should("eq", 200);
          });
          cy.request(`/api/tracking/${order.tracking_token}`).then(({ body }) => {
            expect(body.order.fulfillment_method).to.eq(fulfillment);
            expect(body.order.payment_method).to.eq(payment);
            expect(body.order.order_status).to.eq(terminalStatus);
            expect(Number(body.order.total_amount)).to.eq(expectedTotal);
          });
          cy.visit(`/track/${order.tracking_token}`);
          cy.contains("h1", terminalStatus).should("be.visible");
          cy.contains("button", "Show order summary").click();
          cy.contains(description).should("be.visible");
          cy.contains(delivery ? "Your laundry has been delivered." : "You've collected your laundry.").should("not.exist");
          if (!delivery) cy.get('[data-cy="tracking-view"]').should("not.contain", "rider");
        });
      });
    }
  }
});
