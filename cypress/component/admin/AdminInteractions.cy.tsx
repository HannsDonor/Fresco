import { useState } from "react";
import { ConfirmDialog } from "@/components/admin/AdminUI";
import OrdersManager from "@/components/admin/OrdersManager";
import AdminShell from "@/components/admin/AdminShell";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";

function DialogExample() {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Open confirmation</button>{open && <ConfirmDialog title="Confirm change" onClose={() => setOpen(false)} onConfirm={() => setOpen(false)}>Review this change before continuing.</ConfirmDialog>}</>;
}

describe("Admin interactions", () => {
  it("traps dialog focus, supports Escape, and restores the trigger", () => {
    cy.mount(<DialogExample />);
    cy.contains("button", "Open confirmation").click();
    cy.contains("button", "Cancel").should("be.focused");
    cy.contains("button", "Confirm").focus().trigger("keydown", { key: "Tab" });
    cy.focused().should("have.attr", "aria-label", "Close confirm change");
    cy.focused().trigger("keydown", { key: "Escape" });
    cy.get('[role="dialog"]').should("not.exist");
    cy.contains("button", "Open confirmation").should("be.focused");
  });

  it("paginates orders and resets the page when filters change", () => {
    const orders = Array.from({ length: 13 }, (_, index) => ({
      order_id: index + 1, order_reference: `FRC-QA-${index + 1}`, customer_name: `Cypress Customer ${index + 1}`,
      customer_phone: "09123456789", service_name: "Wash and Fold", pickup_date: "2026-12-10", pickup_time: "10:00",
      order_status: "Pending", payment_status: null, payment_method: null, total_amount: "120.00",
    }));
    cy.intercept("GET", "**/api/admin/orders?*", { body: { success: true, orders } }).as("orders");
    cy.mount(<OrdersManager />);
    cy.wait("@orders");
    cy.get('[data-cy="orders-table"] tbody tr').should("have.length", 10);
    cy.get('[aria-label="Orders table"]').should($region => {
      expect($region[0].scrollHeight).to.be.greaterThan($region[0].clientHeight);
      expect($region[0].clientHeight).to.be.at.most(416);
    }).scrollTo("bottom");
    cy.contains("tr", "FRC-QA-10").should("be.visible");
    cy.get('[aria-label="Orders table"]').then($region => {
      expect($region[0].scrollTop).to.be.greaterThan(0);
      const header = $region[0].querySelector("thead")!;
      expect(Math.abs(header.getBoundingClientRect().top - $region[0].getBoundingClientRect().top)).to.be.lessThan(2);
    });
    cy.contains("Page 1 of 2").should("be.visible");
    cy.get('[aria-label="Next page"]').click();
    cy.get('[data-cy="orders-table"] tbody tr').should("have.length", 3);
    cy.get('[data-cy="orders-table"]').should("contain", "FRC-QA-13").and("contain", "Not recorded");
    cy.get('select[aria-label="Filter by status"]').select("Pending");
    cy.wait("@orders");
    cy.contains("Page 1 of 2").should("be.visible");
  });

  [1280, 375].forEach(width => {
    it(`requires logout confirmation and preserves the session when cancelled at ${width}px`, () => {
      cy.viewport(width, 900);
      const push = cy.stub().as("navigate");
      cy.intercept("POST", "/api/auth/logout", { delay: 300, body: { success: true } }).as("logout");
      cy.mount(<PathnameContext.Provider value="/admin"><AdminShell adminName="Cypress Admin"><p>Admin content</p></AdminShell></PathnameContext.Provider>, { router: { push } });
      if (width < 1024) cy.get('[aria-label="Open menu"]').click();
      cy.get('[data-cy="admin-logout"]').click();
      cy.contains("Are you sure you want to log out").should("be.visible");
      cy.contains("button", "Cancel").should("be.focused").click();
      cy.get('[data-cy="admin-logout"]').should("be.focused");
      cy.get("@logout.all").should("have.length", 0);
      cy.get("@navigate").should("not.have.been.called");
      cy.get('[data-cy="admin-logout"]').click();
      cy.contains("button", "Yes, log out").click();
      cy.contains("button", "Logging out...").should("be.disabled");
      cy.wait("@logout");
      cy.get("@logout.all").should("have.length", 1);
      cy.get("@navigate").should("have.been.calledWith", "/admin/login");
    });
  });
});
