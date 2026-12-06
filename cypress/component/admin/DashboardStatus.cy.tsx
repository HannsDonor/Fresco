import AdminDashboard from "@/components/admin/AdminDashboard";
import { LAUNDRY_STATUSES } from "@/lib/constants";
import type { DashboardData } from "@/lib/types";

const dashboard: DashboardData = {
  summary: { total: 8, pending: 1, active: 3, readyForPickup: 0, completed: 3, cancelled: 0, todayOrders: 0 },
  capacity: { date: "2026-12-06", usedKg: 0, dailyCapacityKg: 100, remainingKg: 100 },
  statusCounts: [
    ...LAUNDRY_STATUSES.map(status => ({ status, count: status === "Pending" ? 1 : ["Accepted", "Completed"].includes(status) ? 3 : 0 })),
    { status: "", count: 1 },
    { status: "   ", count: 0 },
  ],
  recentOrders: [],
  todayPickups: [],
};

type BrowserNode = { nodeId: number; attributes?: string[]; children?: BrowserNode[]; contentDocument?: BrowserNode; shadowRoots?: BrowserNode[] };
const hoveredNodes = new Map<string, number>();
function hoverKpi(id: string, active: boolean) {
  return cy.then(async () => {
    const protocol = (command: string, params = {}) => Cypress.automation("remote:debugger:protocol", { command, params });
    if (!active) {
      await protocol("CSS.forcePseudoState", { nodeId: hoveredNodes.get(id), forcedPseudoClasses: [] });
      hoveredNodes.delete(id);
      return;
    }
    await protocol("DOM.enable");
    await protocol("CSS.enable");
    await protocol("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
    const { root } = await protocol("DOM.getDocument", { depth: -1, pierce: true }) as { root: BrowserNode };
    function find(node: BrowserNode): BrowserNode | undefined {
      const attributes = node.attributes ?? [];
      for (let index = 0; index < attributes.length; index += 2) {
        if (attributes[index] === "data-cy" && attributes[index + 1] === id) return node;
      }
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? []), ...(node.contentDocument ? [node.contentDocument] : [])]) {
        const match = find(child);
        if (match) return match;
      }
    }
    const card = find(root);
    expect(card?.nodeId, id).to.be.a("number");
    hoveredNodes.set(id, card!.nodeId);
    await protocol("CSS.forcePseudoState", { nodeId: card!.nodeId, forcedPseudoClasses: ["hover"] });
  });
}

describe("Dashboard status distribution", () => {
  it("omits blank statuses and calculates the chart from named statuses while retaining the all-order KPI", () => {
    cy.intercept("GET", "/api/admin/dashboard", { body: { success: true, ...dashboard } }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);
    cy.wait("@dashboard");
    cy.get('[data-cy="kpi-total"] > strong').should("have.text", "8");
    cy.get(".admin-donut strong").should("have.text", "7");
    cy.get('[data-cy="status-count"]').should("have.length", LAUNDRY_STATUSES.length).each($row => {
      expect($row.attr("data-status")?.trim()).not.to.eq("");
    });
    cy.get('[data-cy="status-count"][data-status="Pending"] small').should("have.text", "14.3%");
    cy.get('[data-cy="status-count"][data-status="Accepted"] small').should("have.text", "42.9%");
    cy.get('[data-cy="status-count"][data-status="Completed"] small').should("have.text", "42.9%");
    cy.get(".admin-donut svg > circle").should("have.length", 4);
  });

  it("shows an accurate empty state when every order has a blank status", () => {
    cy.intercept("GET", "/api/admin/dashboard", { body: { success: true, ...dashboard, statusCounts: [{ status: "", count: 8 }] } }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);
    cy.wait("@dashboard");
    cy.get('[data-cy="kpi-total"] > strong').should("have.text", "8");
    cy.contains("No orders with a recorded status yet.").should("be.visible");
    cy.get(".admin-donut, .admin-status-legend").should("not.exist");
  });

  it("shows information when any KPI card is hovered and uses real status breakdowns", () => {
    cy.intercept("GET", "/api/admin/dashboard", { body: { success: true, ...dashboard } }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);
    cy.wait("@dashboard");
    ["total", "pending", "active", "readyForPickup", "completed", "todayOrders"].forEach(key => {
      const id = `kpi-${key}`;
      hoverKpi(id, true);
      cy.get(`[data-cy="${id}"] [role="tooltip"]`).should("be.visible");
      hoverKpi(id, false);
      cy.get(`[data-cy="${id}"] [role="tooltip"]`).should("not.be.visible");
    });
    cy.get('[data-cy="kpi-active"]').focus();
    cy.get('[data-cy="kpi-active"] [role="tooltip"]').should("contain", "Accepted").and("contain", "In Progress");
    cy.get('[data-cy="kpi-active"] dd').then($counts => expect([...$counts].map(row => row.textContent)).to.deep.eq(["3", "0"]));
  });

  it("supports keyboard dismissal and keeps mobile KPI information inside the screen", () => {
    cy.viewport(320, 900);
    cy.intercept("GET", "/api/admin/dashboard", { body: { success: true, ...dashboard } }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);
    cy.wait("@dashboard");
    ["total", "pending", "active", "readyForPickup", "completed", "todayOrders"].forEach(key => {
      cy.get(`[data-cy="kpi-${key}"]`).focus();
      cy.get(`[data-cy="kpi-${key}"] [role="tooltip"]`).should("be.visible").and($tip => {
        const bounds = $tip[0].getBoundingClientRect();
        expect(bounds.left).to.be.at.least(0);
        expect(bounds.right).to.be.at.most(320);
      });
      cy.get(`[data-cy="kpi-${key}"]`).trigger("keydown", { key: "Escape" });
      cy.get(`[data-cy="kpi-${key}"] [role="tooltip"]`).should("not.be.visible");
    });
  });
});
