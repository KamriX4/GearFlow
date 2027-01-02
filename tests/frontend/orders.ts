import type { Route } from "@playwright/test";
import type { EstimateLine, Estimate, InboxItem, OrderDetails } from "../../workshop-frontend/app/utils/orders";
import { repairStates } from "../../workshop-frontend/app/utils/bookingStatus";

export const demo = {
  client: "klient@example.test",
  advisor: "doradca@example.test",
  password: "GearFlow123!",
};

export class SimulatedOrders {
  private records = new Map<number, { order: OrderDetails; owner?: number; vehicleId: number; token?: string }>();
  private notices: (InboxItem & { owner: number })[] = [];
  private sequence = 0;
  private clock = Date.parse("2030-01-03T07:00:00Z");
  now() {
    this.clock += 60000;
    return new Date(this.clock).toISOString();
  }

  notify(owner: number | undefined, kind: InboxItem["kind"], text: string, order?: OrderDetails, token?: string) {
    if (!owner) return;
    this.notices.unshift({
      owner, id: ++this.sequence, kind, text, createdAt: this.now(), read: false,
      orderId: order?.id ?? null, orderNumber: order?.orderNumber ?? null,
      trackingToken: (order ? this.records.get(order.id)?.token : token) ?? null,
    });
  }

  receive(owner: number | undefined, vehicle: Pick<OrderDetails, "id" | "brand" | "model" | "licensePlate">,
    fault: string, receivedAt: string, token?: string) {
    const id = this.records.size + 1;
    const order: OrderDetails = {
      id, orderNumber: "ZL/" + receivedAt.slice(0, 4) + "/" + String(id).padStart(3, "0"),
      brand: vehicle.brand, model: vehicle.model, licensePlate: vehicle.licensePlate, receivedAt,
      hasClient: !!owner, intakeMileage: 126450, clientFaultDescription: fault, status: "Received",
      workSummary: null, mechanicDiagnosis: null, messages: [], estimates: [],
    };
    this.clock = Math.max(this.clock, Date.parse(receivedAt));
    this.records.set(id, { order, owner, vehicleId: vehicle.id, token });
    this.notify(owner, "Status", "Received", order);
    return order;
  }

  message(order: OrderDetails, text: string, advisor: boolean) {
    order.messages.push({
      id: ++this.sequence, kind: advisor ? "Advisor" : "Client", text, createdAt: this.now(),
    });
    if (advisor) this.notify(this.records.get(order.id)?.owner, "Advisor", text, order);
  }

  publish(order: OrderDetails, lines: EstimateLine[], note: string) {
    const last = order.estimates[0];
    if (last?.status === "Pending") last.status = "Superseded";
    const items = lines.map(({ type, name, quantity, unitPriceNet, vatRate }) => {
      const net = Math.round(Math.round(quantity * 100) * Math.round(unitPriceNet * 100) / 100);
      const vat = Math.round(net * vatRate / 100);
      return { type, name, quantity, unitPriceNet, vatRate, net: net / 100, vat: vat / 100, gross: (net + vat) / 100 };
    });
    const sum = (field: "net" | "vat" | "gross") => items.reduce((total, item) => total + Math.round(item[field] * 100), 0) / 100;
    const estimate: Estimate = {
      version: order.estimates.length + 1, lines: items, currency: "PLN", status: "Pending",
      net: sum("net"), vat: sum("vat"), gross: sum("gross"), publishedAt: this.now(), decidedAt: null, note,
    };
    order.estimates.unshift(estimate);
    order.status = "AwaitingApproval";
    this.notify(this.records.get(order.id)?.owner, "Estimate", "Kosztorys do akceptacji · wersja " + estimate.version, order);
    return estimate;
  }

  async handle(route: Route, client: number | undefined, advisor: boolean) {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname.slice("/api/Orders".length);
    const ok = (json?: unknown) => json == null ? route.fulfill({ status: 204 }) : route.fulfill({ json });
    const fail = (status: number, message = "Brak dostępu.") => route.fulfill({ status, json: { message } });
    const items = this.notices.filter(n => n.owner === client);
    if (path === "/inbox" && method === "GET") {
      if (!client) return ok({ role: advisor ? "Advisor" : "Guest" });
      return ok({ role: "Client", items: items.slice(0, 100).map(({ owner, ...item }) => item),
        unread: items.filter(n => !n.read).length });
    }
    if (!client && !advisor) return fail(401);
    const read = path.match(/^\/inbox\/(\d+)\/read$/);
    if (read && method === "POST") {
      const single = new URL(request.url()).searchParams.get("single") === "true";
      for (const n of items) if (single ? n.id === Number(read[1]) : n.id <= Number(read[1])) n.read = true;
      return ok();
    }
    if (!path && method === "GET") {
      if (!advisor) return fail(403);
      return ok([...this.records.values()].reverse().map(({ order }) => ({
        id: order.id, status: order.status, orderNumber: order.orderNumber, brand: order.brand,
        model: order.model, licensePlate: order.licensePlate, hasClient: order.hasClient,
      })));
    }
    const [, id, action] = path.split("/");
    const record = this.records.get(Number(id));
    if (!record || (!advisor && record.owner !== client)) return fail(404);
    const { order, owner } = record;
    if (!action && method === "GET") return ok(order);
    const data = request.postDataJSON() ?? {};
    const latest = order.estimates[0];
    if (action === "messages" && method === "POST" && owner) {
      if (!data.text?.trim() || data.text.length > 1000) return fail(400);
      this.message(order, data.text.trim(), advisor);
      return ok();
    }
    if (action === "decision" && method === "POST" && client) {
      if (latest?.status !== "Pending" || latest.version !== data.version || order.status !== "AwaitingApproval")
        return fail(409, "Ta wersja nie jest już dostępna do akceptacji. Odśwież zlecenie.");
      if (typeof data.accept !== "boolean") return fail(400);
      latest.status = data.accept ? "Accepted" : "Declined";
      latest.decidedAt = this.now();
      order.status = data.accept ? "EstimateAccepted" : "EstimateDeclined";
      return ok();
    }
    if (!advisor) return fail(403);
    if (action === "export" && method === "GET") {
      if (latest?.status !== "Accepted") return fail(409);
      return ok({ source: "GearFlow", externalId: "order-" + id + "-v" + latest.version,
        orderNumber: order.orderNumber, clientId: owner, vehicleId: record.vehicleId, estimate: latest });
    }
    if (action === "estimates" && method === "POST" && owner) {
      if ((latest?.version ?? 0) !== data.previousVersion || ["Completed", "Cancelled"].includes(order.status))
        return fail(409, "Zlecenie lub kosztorys uległy zmianie. Odśwież dane.");
      if (!data.lines?.length || data.lines.length > 100 || data.note?.length > 1000 ||
          data.lines.some((l: EstimateLine) => !l.name?.trim() || l.name.length > 250 ||
            !["Labor", "Part"].includes(l.type) || l.quantity <= 0 || l.quantity > 10000 ||
            l.unitPriceNet < 0 || l.unitPriceNet > 1000000 || !Number.isInteger(l.vatRate) ||
            l.vatRate < 0 || l.vatRate > 100)) return fail(400, "Sprawdź pozycje kosztorysu.");
      return ok(this.publish(order, data.lines, data.note));
    }
    if (action === "report" && method === "PATCH") {
      if (!Object.hasOwn(repairStates, data.status) || data.summary?.length > 1500 || data.diagnosis?.length > 1500)
        return fail(400);
      if (order.status !== data.status) {
        if (latest?.status === "Pending" || ["EstimateAccepted", "EstimateDeclined", "AwaitingApproval"].includes(data.status))
          return fail(409, "Ten etap zależy od decyzji dotyczącej kosztorysu.");
        this.notify(owner, "Status", data.status, order);
      } else if (order.mechanicDiagnosis !== data.diagnosis || order.workSummary !== data.summary) {
        this.notify(owner, "Report", "Zaktualizowano diagnozę lub opis prac.", order);
      }
      order.status = data.status;
      order.mechanicDiagnosis = data.diagnosis;
      order.workSummary = data.summary;
      return ok();
    }
    return fail(404);
  }
}
