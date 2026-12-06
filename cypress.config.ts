import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "cypress";
import mysql from "mysql2/promise";
import type { RowDataPacket } from "mysql2";

const localEnvPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(localEnvPath)) process.loadEnvFile(localEnvPath);

async function cleanupTestBooking(orderId: number): Promise<null> {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new Error("Refusing cleanup because the order ID is invalid.");
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: "fresco_laundry_test",
  });
  try {
    await connection.beginTransaction();
    const [orders] = await connection.execute<RowDataPacket[]>(
      "SELECT customer_id, customer_name, order_reference FROM laundry_orders WHERE order_id = ?",
      [orderId]
    );
    if (
      !orders[0] ||
      !String(orders[0].customer_name ?? "").startsWith("Cypress ")
    ) {
      await connection.rollback();
      return null;
    }

    await connection.execute(
      "DELETE FROM audit_logs WHERE order_reference = ?",
      [orders[0].order_reference]
    );
    await connection.execute(
      "DELETE FROM laundry_orders WHERE order_id = ? AND customer_name LIKE 'Cypress %'",
      [orderId]
    );
    await connection.execute(
      `DELETE FROM customers
       WHERE customer_id = ? AND name LIKE 'Cypress %'
         AND NOT EXISTS (SELECT 1 FROM laundry_orders WHERE customer_id = ?)`,
      [orders[0].customer_id, orders[0].customer_id]
    );
    await connection.commit();
    return null;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

async function testBookingFulfillment(orderId: number) {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new Error("Invalid test order ID.");
  }
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: "fresco_laundry_test",
  });
  try {
    const [orders] = await connection.execute<RowDataPacket[]>(
      `SELECT o.fulfillment_method, o.requested_payment_method, o.delivery_address,
              o.total_amount, s.starting_price
       FROM laundry_orders o
       JOIN services_offered s ON s.service_id = o.service_id
       WHERE o.order_id = ? AND o.customer_name LIKE 'Cypress %'`,
      [orderId]
    );
    if (!orders[0]) throw new Error("Only Cypress test bookings can be inspected.");
    return orders[0];
  } finally {
    await connection.end();
  }
}

async function adminDataSnapshot() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST ?? "localhost", port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root", password: process.env.DB_PASSWORD ?? "",
    database: "fresco_laundry_test",
  });
  try {
    const [orders] = await connection.query("SELECT order_id, service_id, load_type, order_status, DATE_FORMAT(created_at, '%Y-%m-%d') AS created_date, DATE_FORMAT(pickup_date, '%Y-%m-%d') AS pickup_date FROM laundry_orders");
    const [payments] = await connection.query("SELECT payment_id, order_id, amount, payment_status, payment_method, DATE_FORMAT(payment_date, '%Y-%m-%d') AS paid_date FROM payments");
    const [settings] = await connection.query<RowDataPacket[]>("SELECT daily_capacity_kg, small_load_kg, medium_load_kg, large_load_kg FROM shop_information ORDER BY shop_id LIMIT 1");
    return { orders, payments, settings: settings[0] };
  } finally { await connection.end(); }
}

export default defineConfig({
  video: false,
  screenshotOnRunFailure: true,
  viewportWidth: 1280,
  viewportHeight: 900,

  env: {
    adminUsername: "cypress_admin",
    adminPassword: "Cypress_Test_Only_2026!",
  },

  e2e: {
    baseUrl: "http://localhost:3000",
    specPattern: "cypress/e2e/**/*.cy.ts",
    supportFile: "cypress/support/e2e.ts",
    defaultCommandTimeout: 10_000,
    setupNodeEvents(on) {
      on("task", { cleanupTestBooking, testBookingFulfillment, adminDataSnapshot });
      on("before:browser:launch", (browser, options) => {
        if (browser.family === "chromium" && browser.name !== "electron") {
          options.args.push("--window-size=1660,1100", "--force-device-scale-factor=1");
        }
        return options;
      });
    },
  },

  component: {
    specPattern: "cypress/component/**/*.cy.tsx",
    supportFile: "cypress/support/component.ts",
    devServer: {
      framework: "next",
      bundler: "webpack",
    },
  },
});
