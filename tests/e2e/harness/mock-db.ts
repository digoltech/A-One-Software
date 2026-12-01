/**
 * High-Fidelity In-Memory Prisma Store for A-One Standalone E2E Tests.
 *
 * Implements single-tenant Prisma query methods ($transaction, findUnique,
 * findUniqueOrThrow, findFirst, findMany, create, createMany, update,
 * updateMany, delete, deleteMany, upsert, count) across all operational models.
 */

export type Row = Record<string, any>;

export interface MockStoreTables {
  companyProfile: Row[];
  user: Row[];
  session: Row[];
  branch: Row[];
  bus: Row[];
  driver: Row[];
  route: Row[];
  stop: Row[];
  boardingPoint: Row[];
  trip: Row[];
  tripSeat: Row[];
  seatHold: Row[];
  booking: Row[];
  bookingPassenger: Row[];
  paymentRecord: Row[];
  refundRecord: Row[];
  financeLedger: Row[];
  financeSettings: Row[];
  cancellationTier: Row[];
  auditLog: Row[];
  role: Row[];
  partnerOperator: Row[];
  userDocument: Row[];
  notification: Row[];
  notificationPreference: Row[];
  [key: string]: Row[];
}

export class MockDatabase {
  public tables: MockStoreTables;
  private idCounter = 0;

  constructor() {
    this.tables = this.createEmptyTables();
  }

  private createEmptyTables(): MockStoreTables {
    return {
      companyProfile: [],
      user: [],
      session: [],
      branch: [],
      bus: [],
      driver: [],
      route: [],
      stop: [],
      boardingPoint: [],
      trip: [],
      tripSeat: [],
      seatHold: [],
      booking: [],
      bookingPassenger: [],
      paymentRecord: [],
      refundRecord: [],
      financeLedger: [],
      financeSettings: [],
      cancellationTier: [],
      auditLog: [],
      role: [],
      partnerOperator: [],
      userDocument: [],
      notification: [],
      notificationPreference: [],
    };
  }

  public reset(): void {
    for (const key of Object.keys(this.tables)) {
      this.tables[key] = [];
    }
    this.idCounter = 0;
  }

  public matches(row: Row, where: Row = {}): boolean {
    if (!where || Object.keys(where).length === 0) return true;

    return Object.entries(where).every(([key, value]) => {
      if (key === "OR" && Array.isArray(value)) {
        return value.some((condition: Row) => this.matches(row, condition));
      }
      if (key === "AND" && Array.isArray(value)) {
        return value.every((condition: Row) => this.matches(row, condition));
      }
      if (key === "NOT") {
        return !this.matches(row, value);
      }

      const rowVal = row[key];

      if (value && typeof value === "object" && !(value instanceof Date)) {
        if ("equals" in value) {
          if (value.mode === "insensitive" && typeof rowVal === "string") {
            return rowVal.toLowerCase() === String(value.equals).toLowerCase();
          }
          return rowVal === value.equals;
        }
        if ("contains" in value) {
          const needle = String(value.contains).toLowerCase();
          const haystack = String(rowVal ?? "").toLowerCase();
          return haystack.includes(needle);
        }
        if ("startsWith" in value) {
          return String(rowVal ?? "").toLowerCase().startsWith(String(value.startsWith).toLowerCase());
        }
        if ("in" in value && Array.isArray(value.in)) {
          return value.in.includes(rowVal);
        }
        if ("notIn" in value && Array.isArray(value.notIn)) {
          return !value.notIn.includes(rowVal);
        }
        if ("gt" in value) return rowVal > value.gt;
        if ("gte" in value) return rowVal >= value.gte;
        if ("lt" in value) return rowVal < value.lt;
        if ("lte" in value) return rowVal <= value.lte;
        if ("not" in value) {
          if (value.not === null) return rowVal !== null;
          return rowVal !== value.not;
        }
        if ("has" in value) {
          return Array.isArray(rowVal) && rowVal.includes(value.has);
        }
        if ("hasSome" in value && Array.isArray(value.hasSome)) {
          return Array.isArray(rowVal) && value.hasSome.some((v: any) => rowVal.includes(v));
        }

        // Nested relation match
        if (rowVal && typeof rowVal === "object") {
          return this.matches(rowVal, value);
        }
        return false;
      }

      if (value === null) {
        return rowVal === null || rowVal === undefined;
      }

      if (value instanceof Date) {
        return rowVal instanceof Date && rowVal.getTime() === value.getTime();
      }

      return rowVal === value;
    });
  }

  private decorate(tableName: string, row: Row | undefined): Row | null {
    if (!row) return null;
    const cloned = { ...row };

    // Relation decorators
    if (tableName === "user") {
      if (row.branchId) {
        cloned.branch = this.tables.branch.find((b) => b.id === row.branchId) || null;
      }
    }
    if (tableName === "booking") {
      cloned.passengers = this.tables.bookingPassenger.filter((p) => p.bookingId === row.id);
      cloned.payments = this.tables.paymentRecord.filter((p) => p.bookingId === row.id);
      cloned.trip = this.tables.trip.find((t) => t.id === row.tripId) || null;
      if (row.branchId) {
        cloned.branch = this.tables.branch.find((b) => b.id === row.branchId) || null;
      }
    }
    if (tableName === "trip") {
      cloned.bus = this.tables.bus.find((b) => b.id === row.busId) || null;
      cloned.route = this.tables.route.find((r) => r.id === row.routeId) || null;
      cloned.driver = this.tables.driver.find((d) => d.id === row.driverId) || null;
      cloned.seats = this.tables.tripSeat.filter((s) => s.tripId === row.id);
    }
    if (tableName === "route") {
      cloned.stops = this.tables.stop
        .filter((s) => s.routeId === row.id)
        .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
    }

    return cloned;
  }

  private nextId(prefix: string): string {
    return `${prefix}_${++this.idCounter}_${Math.random().toString(36).substring(2, 7)}`;
  }

  public createClient(): any {
    const client: any = {
      $transaction: async (arg: any) => {
        if (typeof arg === "function") {
          const snapshot: Record<string, any[]> = {};
          for (const key of Object.keys(this.tables)) {
            snapshot[key] = [...this.tables[key]];
          }
          try {
            return await arg(client);
          } catch (err) {
            for (const key of Object.keys(snapshot)) {
              this.tables[key] = snapshot[key];
            }
            throw err;
          }
        }
        if (Array.isArray(arg)) {
          const results = [];
          for (const item of arg) {
            results.push(await item);
          }
          return results;
        }
        return arg;
      },
      $queryRaw: async () => [],
      $executeRaw: async () => 1,
    };

    const tableKeys = Object.keys(this.tables);

    for (const table of tableKeys) {
      client[table] = {
        findUnique: async ({ where }: { where: Row }) => {
          const row = this.tables[table].find((r) => this.matches(r, where));
          return this.decorate(table, row);
        },
        findUniqueOrThrow: async ({ where }: { where: Row }) => {
          const row = this.tables[table].find((r) => this.matches(r, where));
          if (!row) throw new Error(`Record not found in ${table}`);
          return this.decorate(table, row);
        },
        findFirst: async ({ where = {}, orderBy }: { where?: Row; orderBy?: Row } = {}) => {
          let rows = this.tables[table].filter((r) => this.matches(r, where));
          if (orderBy) {
            const [field, dir] = Object.entries(orderBy)[0] ?? [];
            if (field) {
              rows.sort((a, b) => (dir === "desc" ? (b[field] > a[field] ? 1 : -1) : a[field] > b[field] ? 1 : -1));
            }
          }
          const row = rows[0];
          return this.decorate(table, row);
        },
        findMany: async ({ where = {}, orderBy, take, skip }: { where?: Row; orderBy?: Row; take?: number; skip?: number } = {}) => {
          let rows = this.tables[table].filter((r) => this.matches(r, where));
          if (orderBy) {
            const [field, dir] = Object.entries(orderBy)[0] ?? [];
            if (field) {
              rows.sort((a, b) => (dir === "desc" ? (b[field] > a[field] ? 1 : -1) : a[field] > b[field] ? 1 : -1));
            }
          }
          if (typeof skip === "number") rows = rows.slice(skip);
          if (typeof take === "number") rows = rows.slice(0, take);
          return rows.map((r) => this.decorate(table, r));
        },
        create: async ({ data }: { data: Row }) => {
          if (table === "companyProfile" && this.tables.companyProfile.length >= 1) {
            throw new Error("SINGLETON_VIOLATION: CompanyProfile cannot have more than 1 record.");
          }
          const row: Row = {
            id: data.id || (table === "companyProfile" ? "default" : this.nextId(table)),
            ...data,
            createdAt: data.createdAt || new Date(),
            updatedAt: data.updatedAt || new Date(),
          };
          this.tables[table].push(row);
          return this.decorate(table, row);
        },
        createMany: async ({ data }: { data: Row[] }) => {
          if (table === "companyProfile" && (this.tables.companyProfile.length + data.length > 1)) {
            throw new Error("SINGLETON_VIOLATION: CompanyProfile cannot have more than 1 record.");
          }
          let count = 0;
          for (const item of data) {
            const row: Row = {
              id: item.id || this.nextId(table),
              ...item,
              createdAt: item.createdAt || new Date(),
              updatedAt: item.updatedAt || new Date(),
            };
            this.tables[table].push(row);
            count++;
          }
          return { count };
        },
        update: async ({ where, data }: { where: Row; data: Row }) => {
          const row = this.tables[table].find((r) => this.matches(r, where));
          if (!row) throw new Error(`Record not found in ${table}`);
          for (const [key, value] of Object.entries(data)) {
            if (value && typeof value === "object" && "increment" in value) {
              row[key] = (row[key] || 0) + value.increment;
            } else if (value && typeof value === "object" && "decrement" in value) {
              row[key] = (row[key] || 0) - value.decrement;
            } else {
              row[key] = value;
            }
          }
          row.updatedAt = new Date();
          return this.decorate(table, row);
        },
        updateMany: async ({ where = {}, data }: { where?: Row; data: Row }) => {
          const rows = this.tables[table].filter((r) => this.matches(r, where));
          for (const row of rows) {
            for (const [key, value] of Object.entries(data)) {
              if (value && typeof value === "object" && "increment" in value) {
                row[key] = (row[key] || 0) + value.increment;
              } else {
                row[key] = value;
              }
            }
            row.updatedAt = new Date();
          }
          return { count: rows.length };
        },
        upsert: async ({ where, create, update }: { where: Row; create: Row; update: Row }) => {
          const existing = this.tables[table].find((r) => this.matches(r, where));
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return this.decorate(table, existing);
          }
          const row: Row = {
            id: create.id || (table === "companyProfile" ? "default" : this.nextId(table)),
            ...create,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          this.tables[table].push(row);
          return this.decorate(table, row);
        },
        delete: async ({ where }: { where: Row }) => {
          const index = this.tables[table].findIndex((r) => this.matches(r, where));
          if (index === -1) throw new Error(`Record not found in ${table}`);
          const [deleted] = this.tables[table].splice(index, 1);
          return this.decorate(table, deleted);
        },
        deleteMany: async ({ where = {} }: { where?: Row } = {}) => {
          const initialLen = this.tables[table].length;
          this.tables[table] = this.tables[table].filter((r) => !this.matches(r, where));
          return { count: initialLen - this.tables[table].length };
        },
        count: async ({ where = {} }: { where?: Row } = {}) => {
          return this.tables[table].filter((r) => this.matches(r, where)).length;
        },
      };
    }

    return client;
  }
}
