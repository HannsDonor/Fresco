const services = [
  { service_id: 21, name: "Wash & Fold", description: "Everyday laundry, washed with care and neatly folded for you.", starting_price: "50.00", icon: "wash" },
  { service_id: 22, name: "Dry Cleaning", description: "A little extra care for your delicate garments and special pieces.", starting_price: "120.50", icon: "sparkles" },
  { service_id: 23, name: "Ironing", description: "Crisp, smooth and ready to wear.", starting_price: 35, icon: "iron" },
  { service_id: 24, name: "Bedding & Linens", description: "Fresh sheets, soft blankets and a better night's sleep. Professional care for your larger laundry items.", starting_price: "150.00", icon: "bed" },
];

const shop = {
  shop_name: "Fixture Laundry Shop",
  phone: "+639171234567",
  email: "hello@fixture-laundry.example",
  address: "Nasugbu, Batangas",
  monday_hours: "8:00 AM - 6:00 PM",
  tuesday_hours: "8:00 AM - 6:00 PM",
  wednesday_hours: "9:00 AM - 5:00 PM",
  thursday_hours: "8:00 AM - 6:00 PM",
  friday_hours: "8:00 AM - 6:00 PM",
  saturday_hours: "9:00 AM - 4:00 PM",
  sunday_hours: "10:00 AM - 3:30 PM",
};

function stubLanding() {
  cy.intercept("GET", "/api/services", { body: { success: true, services } }).as("designServices");
  cy.intercept("GET", "/api/shop-information", { body: { success: true, data: shop } }).as("designShop");
}

function revealSections() {
  ["#services", "#how-it-works", "#contact", ".landing-cta"].forEach((selector) => {
    cy.get(selector).scrollIntoView({ duration: 0 });
    cy.get(selector).should("be.visible");
  });
}

function captureLayout(name: string) {
  // Freeze decorative motion and smooth scrolling during visual review captures.
  cy.then(() => Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setEmulatedMedia",
    params: { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
  }));
  cy.document().then((doc) => {
    doc.documentElement.style.setProperty("scroll-behavior", "auto", "important");
    doc.querySelector<HTMLElement>(".landing-header")!.style.position = "relative";
  });
  cy.scrollTo(0, 0, { duration: 0 });
  cy.window().its("scrollY").should("eq", 0);
  cy.screenshot(`${name}-top`, { capture: "viewport", blackout: ["nextjs-portal"] });
  cy.screenshot(name, { capture: "fullPage", blackout: ["nextjs-portal"] });
  cy.document().then((doc) => {
    doc.documentElement.style.removeProperty("scroll-behavior");
    doc.querySelector<HTMLElement>(".landing-header")!.style.removeProperty("position");
  });
  cy.then(() => Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setEmulatedMedia", params: { features: [] },
  }));
}

describe("Landing design and accessibility", () => {
  beforeEach(stubLanding);

  afterEach(() => {
    cy.then(() => Cypress.automation("remote:debugger:protocol", {
      command: "Emulation.setEmulatedMedia", params: { features: [] },
    }));
  });

  it("preserves dynamic content, contact links, booking IDs, and branding", () => {
    cy.visit("/");
    cy.wait(["@designServices", "@designShop"]);
    cy.title().should("eq", "FresCo | Laundry Made Simple");
    cy.get(".landing-page").should(($page) => {
      expect(getComputedStyle($page[0]).fontFamily).to.match(/poppins/i);
    });
    cy.get(".landing-nav-actions a").should("not.exist");
    cy.get('link[rel="icon"][href="/fresco-icon.svg"]').should("exist");
    cy.get(".landing-service-card").should("have.length", services.length);
    services.forEach((service) => {
      cy.contains(".landing-service-card", service.name).within(() => {
        cy.contains(service.description).should("exist");
        cy.get("a").should("have.attr", "href", `/book?service_id=${service.service_id}`);
      });
      cy.get(`footer a[href="/book?service_id=${service.service_id}"]`).should("contain", service.name);
    });
    cy.contains(".landing-service-card", "Dry Cleaning").should("contain", "₱120.50");
    cy.get("#contact").within(() => {
      cy.contains(shop.address).should("exist");
      cy.get(`a[href="tel:${shop.phone}"]`).should("contain", shop.phone);
      cy.get(`a[href="mailto:${shop.email}"]`).should("contain", shop.email);
      cy.contains(".landing-hours-row", "Wednesday").should("contain", shop.wednesday_hours);
      cy.contains(".landing-hours-row", "Saturday").should("contain", shop.saturday_hours);
      cy.contains(".landing-hours-row", "Sunday").should("contain", shop.sunday_hours);
    });
    cy.get('footer a[href^="tel:"]').should("have.attr", "href", `tel:${shop.phone}`);
    cy.get('footer a[href^="mailto:"]').should("have.attr", "href", `mailto:${shop.email}`);
    cy.get("footer").should("contain", shop.address);
    cy.contains(".landing-footer-hours dl > div", "Saturday").should("contain", shop.saturday_hours);
    cy.contains(".landing-footer-hours dl > div", "Sunday").should("contain", shop.sunday_hours);
    cy.get(".landing-directions").should("have.attr", "href").and("include", encodeURIComponent(shop.address));
    cy.get(".landing-cta a").should("have.attr", "href", "/book");
    cy.get(".landing-service-card a").first().click();
    cy.location("pathname").should("eq", "/book");
    cy.location("search").should("eq", "?service_id=21");
    cy.get(".landing-page").should("not.exist");
    cy.document().then((doc) => expect(getComputedStyle(doc.documentElement).scrollBehavior).to.eq("auto"));
  });

  it("keeps desktop cards aligned and avoids overflow on mobile, tablet, and desktop", () => {
    cy.viewport(1200, 800);
    cy.visit("/");
    cy.wait(["@designServices", "@designShop"]);
    cy.get(".landing-service-card").then(($cards) => {
      const heights = [...$cards].map((card) => card.getBoundingClientRect().height);
      expect(Math.max(...heights) - Math.min(...heights)).to.be.lessThan(1);
    });
    cy.get(".landing-service-book").then(($buttons) => {
      const bottoms = [...$buttons].map((button) => button.getBoundingClientRect().bottom);
      expect(Math.max(...bottoms) - Math.min(...bottoms)).to.be.lessThan(1);
    });
    revealSections();
    captureLayout("landing-desktop");
    [320, 375, 768, 1024, 1440].forEach((width) => {
      cy.viewport(width, 900);
      cy.document().should((doc) => {
        expect(doc.documentElement.scrollWidth, `overflow at ${width}px`).to.be.at.most(width);
      });
      cy.get(".landing-hero-buttons a").each(($button) => {
        const bounds = $button[0].getBoundingClientRect();
        expect(bounds.left).to.be.at.least(0);
        expect(bounds.right).to.be.at.most(width);
      });
    });
    cy.viewport(375, 812);
    revealSections();
    captureLayout("landing-mobile");
  });

  it("never substitutes invented weekend times or a closed label for missing hours", () => {
    cy.intercept("GET", "/api/shop-information", {
      body: { success: true, data: { ...shop, saturday_hours: null, sunday_hours: null } },
    });
    cy.visit("/");
    ["Saturday", "Sunday"].forEach((day) => {
      cy.contains(".landing-hours-row", day).should("contain", "Please call for hours").and("not.contain", "Closed");
      cy.contains(".landing-footer-hours dl > div", day).should("contain", "Please call for hours");
    });
  });

  it("scrolls beneath the sticky header and updates the active section", () => {
    cy.visit("/");
    cy.wait(["@designServices", "@designShop"]);
    ["#services", "#how-it-works", "#contact"].forEach((href) => {
      cy.get(`.landing-desktop-links a[href="${href}"]`).click();
      cy.get(`.landing-desktop-links a[href="${href}"]`).should("have.attr", "aria-current", "location");
      cy.get(href).should(($section) => {
        const top = $section[0].getBoundingClientRect().top;
        expect(top).to.be.at.least(80);
        expect(top).to.be.lessThan(120);
      });
    });
    cy.get(".landing-header").should("have.class", "is-scrolled").and("have.css", "position", "sticky");
    cy.get(".landing-timeline").should("have.attr", "data-reveal", "visible");
  });

  it("closes the mobile menu after navigation and supports Escape", () => {
    cy.viewport(375, 812);
    cy.visit("/");
    cy.get(".landing-menu-toggle").click().should("have.attr", "aria-expanded", "true");
    cy.get('#landing-mobile-menu a[href="#services"]').click();
    cy.get("#landing-mobile-menu").should("not.exist");
    cy.get(".landing-menu-toggle").should("have.attr", "aria-expanded", "false");
    cy.get(".landing-menu-toggle").click();
    cy.get("body").type("{esc}");
    cy.get("#landing-mobile-menu").should("not.exist");
    cy.get(".landing-menu-toggle").should("be.focused");
  });

  it("disables decorative animation and smooth scrolling for reduced motion", () => {
    cy.visit("/");
    cy.then(() => Cypress.automation("remote:debugger:protocol", {
      command: "Emulation.setEmulatedMedia",
      params: { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
    }));
    cy.get(".machine-drum").should("have.css", "animation-name", "none");
    cy.get(".laundry-status").first().should("have.css", "animation-name", "none");
    cy.get(".landing-hero-enter").first().should("have.css", "animation-name", "none");
    cy.get(".landing-reveal").each(($element) => cy.wrap($element).should("have.css", "opacity", "1"));
    cy.document().then((doc) => expect(getComputedStyle(doc.documentElement).scrollBehavior).to.eq("auto"));
  });

  it("preserves API failure feedback and the shared retry action", () => {
    cy.intercept("GET", "/api/services", { statusCode: 503, body: { success: false } });
    cy.intercept("GET", "/api/shop-information", { statusCode: 503, body: { success: false } });
    cy.visit("/");
    cy.contains("Some content couldn't load.").should("be.visible");
    cy.contains("Unable to load services at the moment.").should("exist");
    cy.contains("Unable to load shop information.").should("exist");
    stubLanding();
    cy.contains("button", /^Retry$/).click();
    cy.get(".landing-service-card").should("have.length", services.length);
    cy.get("#contact").should("contain", shop.email);
    cy.contains("Some content couldn't load.").should("not.exist");
  });
});
