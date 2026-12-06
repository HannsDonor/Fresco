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
  readyDeliveries: [{ order_id: 42, order_reference: "FRC-0042", customer_name: "Maria Santos", delivery_address: "12 Rizal Street" }],
};
const dashboardRequest = { method: "GET", pathname: "/api/admin/dashboard" };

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
  it("puts KPIs first and lays out the two schedule cards side by side on desktop", () => {
    cy.viewport(1440, 900);
    cy.intercept(dashboardRequest, { body: { success: true, ...dashboard } }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);
    cy.wait("@dashboard");

    cy.get('[data-cy="admin-dashboard"]').should($dashboard => {
      const kpis = $dashboard.find(".admin-kpi-grid")[0].getBoundingClientRect();
      const capacity = $dashboard.find(".admin-capacity")[0].getBoundingClientRect();
      const overview = $dashboard.find(".admin-dashboard-charts")[0].getBoundingClientRect();
      const recent = $dashboard.find(".admin-recent-orders")[0].getBoundingClientRect();
      const [dispatch, pickups] = [...$dashboard.find(".admin-dashboard-schedules > section")]
        .map(section => section.getBoundingClientRect());

      expect(kpis.bottom).to.be.lessThan(capacity.top);
      expect(capacity.bottom).to.be.lessThan(overview.top);
      expect(overview.bottom).to.be.lessThan(recent.top);
      expect(recent.bottom).to.be.lessThan(dispatch.top);
      expect(dispatch.top).to.equal(pickups.top);
      expect(dispatch.right).to.be.lessThan(pickups.left);
    });
    cy.get('[aria-labelledby="delivery-queue-heading"]').within(() => {
      cy.contains("a", "FRC-0042").should("have.attr", "href", "/admin/orders?order=42");
      cy.contains("12 Rizal Street").should("be.visible");
    });
    cy.contains("h2", "Revenue Overview").should("not.exist");
    cy.contains("h2", "Payment Method Distribution").should("not.exist");

    cy.viewport(375, 900);
    cy.get(".admin-dashboard-schedules > section").should($sections => {
      const [dispatch, pickups] = [...$sections].map(section => section.getBoundingClientRect());
      expect(dispatch.left).to.equal(pickups.left);
      expect(dispatch.bottom).to.be.lessThan(pickups.top);
    });
  });

  it("fetches dashboard data every five minutes and keeps the selected chart range", () => {
    let total = 8;
    cy.clock(0, ["setInterval", "clearInterval"]);
    cy.window().then(win => {
      cy.spy(win, "fetch").as("dashboardFetch");
    });
    cy.intercept(dashboardRequest, request => {
      request.reply({ success: true, ...dashboard, summary: { ...dashboard.summary, total: total++ } });
    }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);

    cy.wait("@dashboard").its("request.query.view").should("eq", "operations");
    cy.contains("button", /^Refresh$/).should("not.exist");
    cy.get('[data-cy="kpi-total"] > strong').should("have.text", "8");
    cy.tick(299_999);
    cy.get("@dashboardFetch").should("have.been.calledOnce");
    cy.tick(1);
    cy.wait("@dashboard");
    cy.get('[data-cy="kpi-total"] > strong').should("have.text", "9");

    cy.get('select[aria-label="Chart time range"]').select("weekly");
    cy.wait("@dashboard").its("request.query.period").should("eq", "weekly");
    cy.tick(300_000);
    cy.wait("@dashboard").its("request.query.period").should("eq", "weekly");
    cy.get('[data-cy="kpi-total"] > strong').should("have.text", "11");
  });

  it("omits blank statuses and calculates the chart from named statuses while retaining the all-order KPI", () => {
    cy.intercept(dashboardRequest, { body: { success: true, ...dashboard } }).as("dashboard");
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
    cy.intercept(dashboardRequest, { body: { success: true, ...dashboard, statusCounts: [{ status: "", count: 8 }] } }).as("dashboard");
    cy.mount(<div className="admin-portal"><AdminDashboard /></div>);
    cy.wait("@dashboard");
    cy.get('[data-cy="kpi-total"] > strong').should("have.text", "8");
    cy.contains("No orders with a recorded status yet.").should("be.visible");
    cy.get(".admin-donut, .admin-status-legend").should("not.exist");
  });

  it("shows information when any KPI card is hovered and uses real status breakdowns", () => {
    cy.intercept(dashboardRequest, { body: { success: true, ...dashboard } }).as("dashboard");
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
    cy.intercept(dashboardRequest, { body: { success: true, ...dashboard } }).as("dashboard");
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
