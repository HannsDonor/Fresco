export {};

const service = {
  service_id: 51,
  name: "Wash & Fold",
  description: "Everyday laundry, washed with care and neatly folded for you.",
  starting_price: "85.50",
  icon: "wash",
};
const hours = "8 AM – 6 PM";
const shop = {
  shop_name: "FresCo",
  gcash_number: "09171234567",
  monday_hours: hours, tuesday_hours: hours, wednesday_hours: hours,
  thursday_hours: hours, friday_hours: hours, saturday_hours: hours, sunday_hours: hours,
};

function futureDate() {
  const date = new Date();
  date.setDate(date.getDate() + 3);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function customerStep() {
  cy.get('[data-cy="booking-name"]').type("Maria Santos");
  cy.get('[data-cy="booking-phone"]').type("9171234567");
  cy.get('[data-cy="booking-address"]').type("123 Rizal Street, Nasugbu, Batangas");
  cy.get('[data-cy="booking-continue"]').click();
}

function laundryStep() {
  cy.get('[data-cy="service-option"]').first().click();
  cy.get('[data-cy="load-type-Medium"]').click();
  cy.get("#instructions").type("Please use unscented detergent.");
  cy.get('[data-cy="booking-continue"]').click();
}

function pickupStep(payment = "Cash") {
  cy.get('[data-cy="fulfillment-Pickup"]').click();
  cy.get(`[data-cy="payment-${payment}"]`).click();
  cy.get('[data-cy="pickup-date"]').type(futureDate());
  cy.get('[data-cy="pickup-time-picker"] [aria-selected="true"]').should("be.visible");
}

function checkResponsive(name: string) {
  [320, 375, 768, 1024, 1440].forEach((width) => {
    cy.viewport(width, 900);
    cy.document().should((doc) => expect(doc.documentElement.scrollWidth, `${name} at ${width}px`).to.be.at.most(width));
    cy.get(".booking-panel").should(($panel) => {
      const bounds = $panel[0].getBoundingClientRect();
      expect(bounds.left).to.be.at.least(0);
      expect(bounds.right).to.be.at.most(width);
    });
  });
  cy.then(() => Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setEmulatedMedia",
    params: { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
  }));
  [375, 1200].forEach((width) => {
    cy.viewport(width, 900);
    cy.window().then((win) => win.scrollTo(0, 0));
    cy.window().its("scrollY").should("eq", 0);
    cy.screenshot(`${name}-${width}`, { capture: "fullPage" });
  });
  cy.then(() => Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setEmulatedMedia", params: { features: [] },
  }));
}

describe("Booking design and interaction", () => {
  beforeEach(() => {
    cy.intercept("GET", "/api/services", { body: { success: true, services: [
      service,
      { service_id: 52, name: "Dry Cleaning", description: "A little extra care for delicate garments and special pieces.", starting_price: 150, icon: "sparkles" },
      { service_id: 53, name: "Ironing", description: "Crisp and ready to wear.", starting_price: 40, icon: "iron" },
      { service_id: 54, name: "Bedding & Linens", description: "Fresh sheets and soft blankets for a better night's sleep.", starting_price: 160, icon: "bed" },
    ] } }).as("designServices");
    cy.intercept("GET", "/api/shop-information", { body: { success: true, data: shop } }).as("designShop");
    cy.visit("/book");
    cy.wait(["@designServices", "@designShop"]);
    cy.get('[data-cy="booking-wizard"][data-ready="true"]').should("be.visible");
  });

  afterEach(() => {
    cy.then(() => Cypress.automation("remote:debugger:protocol", {
      command: "Emulation.setEmulatedMedia", params: { features: [] },
    }));
  });

  it("retains all entered values through backward navigation and draft reload", () => {
    cy.get(".booking-page").should(($page) => expect(getComputedStyle($page[0]).fontFamily).to.match(/poppins/i));
    customerStep();
    cy.get('.booking-progress [aria-current="step"]').should("contain", "Laundry Details");
    cy.get('.booking-progress [data-state="complete"]').should("have.length", 1);
    cy.get("h1").should("be.focused");
    laundryStep();
    pickupStep("GCash");
    cy.get('button[aria-label="Later pickup time"]').click();
    cy.contains("button", "Back").click();
    cy.get('[data-cy="service-option"]').first().should("have.attr", "aria-pressed", "true");
    cy.get('[data-cy="load-type-Medium"]').should("have.attr", "aria-pressed", "true");
    cy.get("#instructions").should("have.value", "Please use unscented detergent.");
    cy.get(".booking-step-content").should("have.attr", "data-direction", "backward");
    cy.contains("button", "Back").click();
    cy.get('[data-cy="booking-name"]').should("have.value", "Maria Santos");
    cy.get('[data-cy="booking-phone"]').should("have.value", "917 123 4567");
    cy.get('[data-cy="booking-address"]').should("have.value", "123 Rizal Street, Nasugbu, Batangas");
    cy.get('[data-cy="booking-continue"]').click();
    cy.get('[data-cy="booking-continue"]').click();
    cy.reload();
    cy.get('[data-cy="booking-wizard"][data-ready="true"]').should("have.attr", "data-step", "3");
    cy.get('[data-cy="payment-GCash"]').should("have.attr", "aria-pressed", "true");
    cy.get('[data-cy="pickup-date"]').should("have.value", futureDate());
    cy.get('[data-cy="pickup-time-picker"] [aria-selected="true"]').should("have.text", "8:30 AM").and("be.visible");
    cy.get('img[alt="GCash QR code"]').should("be.visible");
    cy.get('button[aria-label="View GCash QR code"]').click();
    cy.get('[role="dialog"]').should("be.visible");
    cy.get("body").type("{esc}");
    cy.get('[role="dialog"]').should("not.exist");
  });

  it("keeps every step responsive and accurately renders the receipt", () => {
    checkResponsive("customer");
    customerStep();
    cy.get('[data-cy="service-option"]').should("have.length", 4);
    cy.get('[data-cy="load-type-Small"]').should("contain", "1").and("contain", "3 kg");
    cy.get('[data-cy="load-type-Large"]').should("contain", "7 kg");
    cy.get('[data-cy="service-option"]').first().click();
    cy.get('[data-cy="load-type-Medium"]').click();
    cy.get('[data-cy="service-option"]').should(($cards) => {
      const heights = [...$cards].map((card) => card.getBoundingClientRect().height);
      expect(Math.max(...heights) - Math.min(...heights)).to.be.lessThan(1);
    });
    checkResponsive("laundry");
    laundryStep();
    pickupStep();
    cy.get('[data-cy="payment-Cash"]').should("have.css", "background-color", "rgb(8, 126, 174)");
    checkResponsive("pickup");
    cy.get('[data-cy="booking-continue"]').click();
    cy.get(".booking-receipt").should("contain", "Maria Santos")
      .and("contain", "+63 917 123 4567")
      .and("contain", "123 Rizal Street, Nasugbu, Batangas")
      .and("contain", service.name)
      .and("contain", "Please use unscented detergent.")
      .and("contain", "Cash");
    cy.get(".booking-estimate").should("contain", "₱85.50");
    cy.contains("Final amount may be adjusted after weighing your laundry.").should("be.visible");
    checkResponsive("review");
  });

  it("keeps a failed submission on review and only animates success after a successful request", () => {
    customerStep();
    laundryStep();
    pickupStep();
    cy.get('[data-cy="booking-continue"]').click();
    cy.intercept("POST", "/api/orders", { statusCode: 503, body: { success: false, error: "Please try again shortly." } }).as("failedOrder");
    cy.get('[data-cy="booking-submit"]').click();
    cy.wait("@failedOrder");
    cy.get('[role="alert"]').should("contain", "Please try again shortly.");
    cy.location("pathname").should("eq", "/book");
    cy.get(".booking-success-mark").should("not.exist");
    cy.get(".booking-receipt").should("contain", "Maria Santos");
    cy.intercept("POST", "/api/orders", {
      statusCode: 201, delay: 800,
      body: { success: true, tracking_token: "TRK-ABC123" },
    }).as("successfulOrder");
    cy.intercept("GET", "/api/tracking/TRK-ABC123", { body: { success: true, order: {
      order_reference: "FRC-TEST123", tracking_token: "TRK-ABC123", order_status: "Pending",
      created_at: new Date().toISOString(), pickup_date: futureDate(), pickup_time: "08:00",
      service, customer: { name: "Maria Santos" },
    } } }).as("confirmation");
    cy.get('[data-cy="booking-submit"]').click().should("be.disabled").and("have.attr", "aria-busy", "true");
    cy.wait("@successfulOrder").its("request.body").should("deep.equal", {
      name: "Maria Santos", phone: "+639171234567", address: "123 Rizal Street, Nasugbu, Batangas",
      service_id: 51, load_type: "Medium", fulfillment_method: "Pickup", requested_payment_method: "Cash",
      special_instructions: "Please use unscented detergent.", pickup_date: futureDate(), pickup_time: "08:00",
    });
    cy.wait("@confirmation");
    cy.contains("h1", "Laundry Request Submitted!").should("be.visible");
    cy.get(".booking-success-mark").should("be.visible");
    cy.get(".booking-confirmation-details").should("contain", "FRC-TEST123").and("contain", "Maria Santos");
    cy.get('a[href="/track/TRK-ABC123"]').should("be.visible");
    checkResponsive("confirmation");
  });

  it("respects reduced motion and exposes customer validation errors accessibly", () => {
    cy.then(() => Cypress.automation("remote:debugger:protocol", {
      command: "Emulation.setEmulatedMedia",
      params: { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
    }));
    cy.get('[data-cy="booking-continue"]').click();
    cy.get('[data-cy="booking-name"]').should("have.attr", "aria-invalid", "true").and("have.attr", "aria-describedby", "name-error");
    cy.get("#name-error").should("have.attr", "role", "alert").and("be.visible").and("have.css", "animation-name", "none");
    customerStep();
    cy.get(".booking-step-content").should("have.css", "animation-name", "none");
    cy.get(".booking-progress-line > span").first().should("have.css", "transition-duration", "0s");
    cy.get("h1").should("be.focused");
  });

  it("never shows a success mark for an invalid confirmation token", () => {
    cy.intercept("GET", "/api/tracking/invalid", { statusCode: 404, body: { success: false } });
    cy.visit("/confirmation?token=invalid");
    cy.contains("h1", "We couldn't find your booking").should("be.visible");
    cy.get(".booking-success-mark").should("not.exist");
    cy.get('a[href="/tracking"]').should("be.visible");
  });
});
