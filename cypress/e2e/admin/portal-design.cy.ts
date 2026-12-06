import type { AdminOrderDetail, DashboardData } from "@/lib/types";

type Snapshot = {
  orders: { order_id: number; service_id: number; load_type: string; order_status: string; created_date: string; pickup_date: string }[];
  payments: { payment_id: number; order_id: number; amount: string; payment_status: string; payment_method: string; paid_date: string | null }[];
  settings: { daily_capacity_kg: number; small_load_kg: number; medium_load_kg: number; large_load_kg: number };
};
const sum = (values: { amount: string }[]) => Number(values.reduce((total, row) => total + Number(row.amount), 0).toFixed(2));
function motion(reduce: boolean) {
  return cy.then(() => Cypress.automation("remote:debugger:protocol", { command: "Emulation.setEmulatedMedia", params: { features: reduce ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] } }));
}
function responsive(name: string) {
  [320, 375, 768, 1024, 1440].forEach(width => {
    cy.viewport(width, 900);
    cy.document().should(doc => {
      expect(doc.documentElement.scrollWidth, `${name}: document at ${width}`).to.be.at.most(width);
      const content = doc.querySelector(".admin-content") as HTMLElement;
      expect(content.scrollWidth, `${name}: content at ${width}`).to.be.at.most(content.clientWidth + 1);
      doc.querySelectorAll<HTMLInputElement>(".admin-content input:not([type=file]), .admin-content select").forEach(field => {
        if (!field.getClientRects().length) return;
        const bounds = field.getBoundingClientRect();
        expect(bounds.left, field.id).to.be.at.least(0);
        expect(bounds.right, field.id).to.be.at.most(width);
      });
    });
  });
  motion(true);
  [375, 1440].forEach(width => {
    cy.viewport(width, 900);
    cy.get(".admin-content").scrollTo("top", { ensureScrollable: false });
    cy.screenshot(`admin-${name}-${width}`, { capture: "fullPage" });
    cy.get(".admin-content").scrollTo("bottom", { ensureScrollable: false });
    cy.screenshot(`admin-${name}-lower-${width}`, { capture: "fullPage" });
    cy.get(".admin-content").scrollTo("top", { ensureScrollable: false });
  });
}

describe("FresCo admin design and data consistency", () => {
  afterEach(() => motion(false));

  it("keeps login branding, controls, and validation responsive", () => {
    cy.visit("/admin/login");
    cy.get('[data-cy="login-form"][data-ready="true"]').should("be.visible");
    cy.get('#password').type("Cypress visibility check", { log: false });
    cy.get('[aria-label="Show password"]').click();
    cy.get('#password').should("have.attr", "type", "text");
    cy.get('[aria-label="Hide password"]').click();
    cy.get('#password').should("have.attr", "type", "password").clear();
    motion(true);
    [320, 375, 768, 1440].forEach(width => {
      cy.viewport(width, 900);
      cy.document().should(doc => expect(doc.documentElement.scrollWidth).to.be.at.most(width));
    });
    [375, 1440].forEach(width => { cy.viewport(width, 900); cy.screenshot(`admin-login-${width}`, { capture: "fullPage" }); });
  });

  it("matches dashboard counts, payment totals, charts, and capacity against database records", () => {
    cy.loginAsAdmin();
    cy.createTestBooking().then(({ order_id }) => {
      cy.request("PATCH", `/api/admin/orders/${order_id}/payment`, { amount: 50, payment_method: "Cash", payment_status: "Paid" });
    });
    cy.createTestBooking().then(({ order_id }) => {
      cy.request("PATCH", `/api/admin/orders/${order_id}/payment`, { amount: 75, payment_method: "GCash", payment_status: "Pending" });
    });
    cy.task<Snapshot>("adminDataSnapshot").then(snapshot => {
      ["daily", "weekly", "monthly"].forEach(period => {
        cy.request<DashboardData>(`/api/admin/dashboard?period=${period}`).then(({ body: data }) => {
          const count = (...statuses: string[]) => snapshot.orders.filter(order => statuses.includes(order.order_status)).length;
          expect(data.summary.total).to.eq(snapshot.orders.length);
          expect(data.summary.pending).to.eq(count("Pending"));
          expect(data.summary.active).to.eq(count("Accepted", "In Progress"));
          expect(data.summary.readyForPickup).to.eq(count("Ready for Pickup", "Ready for Delivery"));
          expect(data.summary.completed).to.eq(count("Completed", "Delivered"));
          expect(data.summary.todayOrders).to.eq(snapshot.orders.filter(order => order.created_date === data.capacity.date).length);
          expect(data.statusCounts.reduce((total, row) => total + row.count, 0)).to.eq(snapshot.orders.length);
          data.statusCounts.forEach(row => expect(row.count, row.status).to.eq(count(row.status)));
          const paid = snapshot.payments.filter(payment => payment.payment_status === "Paid");
          expect(data.analytics!.collectedTotal).to.eq(sum(paid));
          expect(data.analytics!.pendingTotal).to.eq(sum(snapshot.payments.filter(payment => payment.payment_status === "Pending")));
          expect(data.analytics!.services.reduce((total, row) => total + row.count, 0)).to.eq(snapshot.orders.length);
          data.analytics!.methods.forEach(row => {
            const matches = paid.filter(payment => payment.payment_method === row.method);
            expect(row.count).to.eq(matches.length);
            expect(row.collected).to.eq(sum(matches));
          });
          expect(data.analytics!.series).to.have.length(period === "daily" ? 14 : 12);
          data.analytics!.series.forEach((point, index, series) => {
            const end = series[index + 1]?.date;
            const inBucket = (date: string | null) => !!date && date >= point.date && (end ? date < end : date <= data.capacity.date);
            expect(point.orders, point.label).to.eq(snapshot.orders.filter(order => inBucket(order.created_date)).length);
            expect(point.collected, point.label).to.eq(sum(paid.filter(payment => inBucket(payment.paid_date))));
          });
          const weight = { Small: Number(snapshot.settings.small_load_kg), Medium: Number(snapshot.settings.medium_load_kg), Large: Number(snapshot.settings.large_load_kg) };
          const used = snapshot.orders.filter(order => order.pickup_date === data.capacity.date && ["Accepted", "In Progress"].includes(order.order_status)).reduce((total, order) => total + (weight[order.load_type as keyof typeof weight] ?? 0), 0);
          expect(data.capacity.usedKg).to.eq(used);
          expect(data.capacity.dailyCapacityKg).to.eq(Number(snapshot.settings.daily_capacity_kg));
          expect(data.capacity.remainingKg).to.eq(Math.max(Number(snapshot.settings.daily_capacity_kg) - used, 0));
          data.todayPickups.forEach(order => { expect(order.pickup_date).to.eq(data.capacity.date); expect(order.order_status).not.to.be.oneOf(["Rejected", "Cancelled"]); });
        });
      });
    });
  });

  it("keeps every admin page responsive with Poppins and the shared primary color", () => {
    cy.createTestBooking();
    cy.visitAdminPage("/admin");
    cy.get('[data-cy="kpi-total"]').should("be.visible");
    cy.get(".admin-shell").should($page => expect(getComputedStyle($page[0]).fontFamily).to.match(/poppins/i));
    cy.get('.admin-nav-link[aria-current="page"]').should("have.css", "background-color", "rgb(8, 126, 174)");
    cy.get('[data-cy="kpi-active"]').focus();
    cy.get('[data-cy="kpi-active"] [role="tooltip"]').should("be.visible");
    cy.screenshot("admin-kpi-details-desktop", { capture: "fullPage" });
    cy.get('[data-cy="kpi-active"]').trigger("keydown", { key: "Escape" }).blur();
    responsive("dashboard");
    cy.get('[aria-label="Open menu"]').should("not.be.visible");
    cy.get('[aria-label="Close menu"]').should("not.be.visible");
    cy.get(".admin-content").scrollTo("bottom");
    cy.window().its("scrollY").should("eq", 0);
    cy.get(".admin-sidebar").should($sidebar => expect($sidebar[0].getBoundingClientRect().top).to.eq(0));
    cy.screenshot("admin-dashboard-lower", { capture: "fullPage" });
    ["orders", "payments", "services", "shop-information", "shop-settings", "profile"].forEach(page => {
      cy.visit(`/admin/${page}`);
      cy.get(".admin-content h1").should("be.visible");
      cy.contains("Loading", { matchCase: false }).should("not.exist");
      responsive(page);
      if (page === "profile") {
        cy.request("/api/admin/audit-logs?limit=10&offset=0").then(({ body }) => {
          if (body.total > 10) {
            cy.intercept("GET", "/api/admin/audit-logs?limit=10&offset=10").as("auditPageTwo");
            cy.get('[aria-label="Next page"]').click();
            cy.wait("@auditPageTwo").its("response.statusCode").should("eq", 200);
            cy.contains("Page 2 of").should("be.visible");
          }
        });
      }
    });
  });

  it("supports the mobile menu, keyboard focus, and reduced motion", () => {
    cy.viewport(375, 812);
    cy.visitAdminPage("/admin");
    cy.get('[aria-label="Open menu"]').click();
    cy.get('[role="dialog"][aria-label="Admin navigation"]').should("be.visible");
    cy.get(".admin-logout").focus().trigger("keydown", { key: "Tab" });
    cy.focused().should("have.attr", "aria-label", "FresCo admin home");
    cy.focused().trigger("keydown", { key: "Escape" });
    cy.get('[aria-label="Open menu"]').should("be.focused").and("have.attr", "aria-expanded", "false");
    motion(true);
    cy.get('[aria-label="Open menu"]').click();
    cy.get(".admin-sidebar").should("have.css", "transition-duration", "0s");
    cy.get('.admin-nav-link[href="/admin/orders"]').click();
    cy.location("pathname").should("eq", "/admin/orders");
    cy.get(".admin-sidebar").should("not.be.visible");
  });

  it("updates the existing payment, shows confirmed totals, and prevents invalid amounts", () => {
    cy.createTestBooking().then(({ order_id, order_reference }) => {
      cy.loginAsAdmin();
      cy.request("PATCH", `/api/admin/orders/${order_id}/payment`, { amount: 50, payment_method: "Cash", payment_status: "Pending" });
      cy.visit("/admin/orders");
      // Open through the existing order search rather than relying on a query alias.
      cy.get('[data-cy="orders-search"]').type(order_reference);
      cy.contains("tr", order_reference).find('button[aria-label^="View order "]').click();
      cy.get('[data-cy="order-details-modal"]').should("be.visible");
      cy.contains(".admin-order-row", "Amount Paid").should("contain", "0");
      cy.contains("summary", "Record Payment").click();
      cy.get(`#pay-amount-${order_id}`).clear().type("0");
      cy.contains("button", "Save Payment").click();
      cy.get('[role="alert"]').should("contain", "Please enter a valid amount.");
      cy.request<{ order: AdminOrderDetail }>(`/api/admin/orders/${order_id}`).then(({ body }) => {
        const paymentIds = body.order.payments.map(payment => payment.payment_id);
        cy.get(`#pay-amount-${order_id}`).clear().type("50");
        cy.get(`#pay-status-${order_id}`).select("Paid");
        cy.contains("button", "Save Payment").click();
        cy.contains("h2", "Confirm payment received?").should("be.visible");
        cy.contains("button", "Confirm Payment").click();
        cy.contains("Payment marked as Paid.").should("be.visible");
        cy.request<{ order: AdminOrderDetail }>(`/api/admin/orders/${order_id}`).then(({ body: updated }) => {
          expect(updated.order.payments.map(payment => payment.payment_id)).to.deep.eq(paymentIds);
          expect(Number(updated.order.total_paid)).to.eq(50);
          expect(updated.order.requested_payment_method).to.eq(body.order.requested_payment_method);
          expect(updated.order.total_amount).to.eq(body.order.total_amount);
        });
      });
      cy.contains("summary", "Record Payment").click();
      cy.get(".admin-dialog-body").scrollTo("top", { ensureScrollable: false });
      [375, 768, 1440].forEach(width => {
        cy.viewport(width, 900);
        cy.get('[data-cy="order-details-modal"]').should($modal => { const bounds = $modal[0].getBoundingClientRect(); expect(bounds.left).to.be.at.least(0); expect(bounds.right).to.be.at.most(width); expect(bounds.bottom).to.be.at.most(900); });
        cy.screenshot(`admin-order-details-${width}`, { capture: "fullPage" });
      });
    });
  });

  it("rejects invalid payment amounts and retains the original collection date on repeats", () => {
    cy.createTestBooking().then(({ order_id }) => {
      cy.loginAsAdmin();
      cy.request("PATCH", `/api/admin/orders/${order_id}`, { order_status: "Accepted" });
      cy.request<{ order: AdminOrderDetail }>(`/api/admin/orders/${order_id}`).then(({ body }) => {
        const paymentId = body.order.payments[0].payment_id;
        cy.request({ method: "PATCH", url: `/api/admin/orders/${order_id}/payment`, body: { amount: 0, payment_method: "Cash", payment_status: "Paid" }, failOnStatusCode: false }).its("status").should("eq", 400);
        cy.request("PATCH", `/api/admin/orders/${order_id}/payment`, { amount: 50, payment_method: "Cash", payment_status: "Paid" });
        cy.request<{ order: AdminOrderDetail }>(`/api/admin/orders/${order_id}`).then(({ body: paid }) => {
          cy.wait(1100);
          cy.request("PATCH", `/api/admin/payments/${paymentId}`, { payment_status: "Paid" });
          cy.request<{ order: AdminOrderDetail }>(`/api/admin/orders/${order_id}`).then(({ body: repeated }) => {
            expect(repeated.order.payments).to.have.length(1);
            expect(repeated.order.payments[0].payment_date).to.eq(paid.order.payments[0].payment_date);
          });
        });
      });
    });
  });
});
