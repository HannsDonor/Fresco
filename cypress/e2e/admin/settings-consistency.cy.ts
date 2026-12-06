import type { AdminShopInfo, DashboardData } from "@/lib/types";

describe("Admin settings consistency", () => {
  let original: Pick<AdminShopInfo, "daily_capacity_kg" | "small_load_kg" | "medium_load_kg" | "large_load_kg"> | undefined;
  afterEach(() => {
    if (original) cy.request("PATCH", "/api/admin/shop-information", original).its("status").should("eq", 200);
  });

  it("validates capacity, saves configured weights, updates the dashboard, and preserves hours", () => {
    cy.visitAdminPage("/admin/shop-settings");
    cy.request<{ data: AdminShopInfo }>("/api/admin/shop-information").then(({ body }) => {
      original = { daily_capacity_kg: body.data.daily_capacity_kg, small_load_kg: body.data.small_load_kg, medium_load_kg: body.data.medium_load_kg, large_load_kg: body.data.large_load_kg };
      cy.request({ method: "PATCH", url: "/api/admin/shop-information", body: { daily_capacity_kg: 0 }, failOnStatusCode: false }).its("status").should("eq", 400);
      const capacity = original.daily_capacity_kg < 1000 ? original.daily_capacity_kg + 1 : 999;
      cy.get("#daily-capacity-kg").clear().type(String(capacity)).should("have.value", String(capacity));
      cy.get("#small_load_kg").clear().type("4").should("have.value", "4");
      cy.intercept("PATCH", "/api/admin/shop-information").as("saveSettings");
      cy.contains("button", "Save Changes").click();
      cy.wait("@saveSettings").then(({ request, response }) => { expect(response?.statusCode, JSON.stringify({ sent: request.body, response: response?.body })).to.eq(200); });
      cy.contains("Shop settings saved successfully.").should("be.visible");
      cy.request<{ data: AdminShopInfo }>("/api/admin/shop-information").then(({ body: saved }) => {
        expect(saved.data.daily_capacity_kg).to.eq(capacity);
        expect(saved.data.small_load_kg).to.eq(4);
        expect(saved.data.medium_load_kg).to.eq(original!.medium_load_kg);
        expect(saved.data.large_load_kg).to.eq(original!.large_load_kg);
        expect(saved.data.hours).to.deep.eq(body.data.hours);
      });
      cy.request<DashboardData>("/api/admin/dashboard").its("body.capacity.dailyCapacityKg").should("eq", capacity);
      cy.reload();
      cy.get("#daily-capacity-kg").should("have.value", String(capacity));
      cy.get("#small_load_kg").should("have.value", "4");
    });
  });
});
