import PaymentsManager from "@/components/admin/PaymentsManager";
import StatusBadge, { PaymentBadge } from "@/components/admin/StatusBadge";

describe("StatusBadge", () => {
  it("renders the order status with its matching color", () => {
    cy.mount(<StatusBadge status="Pending" />);

    cy.contains("Pending")
      .should("be.visible")
      .and("have.class", "bg-amber-100")
      .and("have.class", "text-amber-700");
  });

  it("uses a neutral color for an unknown status", () => {
    cy.mount(<StatusBadge status="Awaiting Review" />);

    cy.contains("Awaiting Review")
      .should("be.visible")
      .and("have.class", "bg-slate-100")
      .and("have.class", "text-slate-600");
  });

  it("renders the payment status", () => {
    cy.mount(<PaymentBadge status="Paid" />);

    cy.contains("Paid")
      .should("be.visible")
      .and("have.class", "bg-emerald-100")
      .and("have.class", "text-emerald-700");
  });
});

describe("PaymentsManager", () => {
  it("marks a pending payment as paid and displays success feedback", () => {
    let isPaid = false;
    cy.intercept({ method: "GET", pathname: "/api/admin/payments" }, (request) => {
      request.reply({
        body: {
          success: true,
          payments: [{
            payment_id: 7,
            order_id: 42,
            amount: "120.00",
            payment_method: "Cash",
            payment_status: isPaid ? "Paid" : "Pending",
            payment_date: null,
            created_at: "2026-11-01T09:00:00.000Z",
            order_reference: "FRC-0042",
            customer_name: "Maria Santos",
          }],
        },
      });
    }).as("payments");
    cy.intercept({ method: "GET", pathname: "/api/admin/payments/analytics" }, (request) => {
      const collected = isPaid ? 120 : 0;
      request.reply({ body: {
        success: true,
        analytics: {
          period: request.query.period,
          series: [{ date: "2026-11-01", label: "Nov 1", collected }],
          methods: isPaid ? [{ method: "Cash", count: 1, collected }] : [],
          collectedTotal: collected,
          pendingTotal: isPaid ? 0 : 120,
          undatedCollected: 0,
        },
      } });
    }).as("paymentAnalytics");
    cy.intercept("PATCH", "/api/admin/payments/7", (request) => {
      expect(request.body).to.deep.equal({ payment_status: "Paid" });
      isPaid = true;
      request.reply({ body: { success: true } });
    }).as("markPaid");
    cy.mount(<PaymentsManager />);

    cy.wait("@payments");
    cy.wait("@paymentAnalytics").its("request.query.period").should("eq", "daily");
    cy.contains("h2", "Revenue Overview").should("be.visible");
    cy.contains("h2", "Payment Method Distribution").should("be.visible");
    cy.get('select[aria-label="Chart time range"]').select("weekly");
    cy.wait("@paymentAnalytics").its("request.query.period").should("eq", "weekly");
    cy.contains("tr", "FRC-0042").contains("button", "Mark Paid").filter(":visible").click();
    cy.get('[role="dialog"]').contains("button", "Confirm payment").click();
    cy.wait("@markPaid");
    cy.contains("Payment marked as Paid.").should("be.visible");
    cy.wait("@payments");
    cy.wait("@paymentAnalytics").its("request.query.period").should("eq", "weekly");
    cy.get('[data-cy="chart-collected"]').should("contain", "₱120");
    cy.contains("tr", "FRC-0042").should("contain.text", "Paid");
  });
});
