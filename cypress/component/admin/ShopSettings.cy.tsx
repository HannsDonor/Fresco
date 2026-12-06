import ShopSettingsManager from "@/components/admin/ShopSettingsManager";

const settings = { daily_capacity_kg: 100, small_load_kg: 3, medium_load_kg: 6, large_load_kg: 7 };
describe("Shop settings form", () => {
  beforeEach(() => {
    cy.intercept("GET", "/api/admin/shop-information", { body: { success: true, data: settings } }).as("settings");
  });

  it("allows clearing number fields and submits the exact configured weights", () => {
    cy.intercept("PATCH", "/api/admin/shop-information", { delay: 300, body: { success: true } }).as("save");
    cy.mount(<ShopSettingsManager />);
    cy.wait("@settings");
    cy.get("#daily-capacity-kg").clear().should("have.value", "").type("101").should("have.value", "101");
    cy.get("#small_load_kg").clear().type("4");
    cy.contains("button", "Save Changes").click();
    cy.contains("button", "Saving...").should("be.disabled");
    cy.wait("@save").its("request.body").should("deep.eq", { ...settings, daily_capacity_kg: 101, small_load_kg: 4 });
    cy.contains("Shop settings saved successfully.").should("be.visible");
  });

  it("keeps the existing positive whole-number validation", () => {
    cy.intercept("PATCH", "/api/admin/shop-information", { body: { success: true } }).as("save");
    cy.mount(<ShopSettingsManager />);
    cy.wait("@settings");
    ["0", "1.5", "1001", ""].forEach(value => {
      cy.get("#daily-capacity-kg").clear();
      if (value) cy.get("#daily-capacity-kg").type(value);
      cy.contains("button", "Save Changes").click();
      cy.get('[role="alert"]').should("contain", "Daily capacity must be a whole number between 1 and 1000.");
    });
    cy.get("@save.all").should("have.length", 0);
  });
});
