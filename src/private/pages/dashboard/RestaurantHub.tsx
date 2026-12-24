import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Utensils,
  ShoppingCart,
  Store,
  Bell,
  CheckCircle2,
  AlertCircle,
  Clock,
  DollarSign,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { TopBar } from "@/components/dashboard/TopBar";
import { RestaurantMenuWorkspace } from "@/components/restaurant-menu/RestaurantMenuWorkspace";

type Tab = "orders" | "menu" | "pos" | "notifications";

const TABS: { id: Tab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: "orders", label: "Live Orders", icon: ShoppingCart },
  { id: "menu", label: "Menu & Google", icon: Utensils },
  { id: "pos", label: "POS Integration", icon: Store },
  { id: "notifications", label: "Notifications", icon: Bell },
];

const liveOrders = [
  { id: "#1082", customer: "Table 4", items: "Ribeye, House Salad, IPA x2", total: "$68", status: "New", time: "2m" },
  { id: "#1081", customer: "Delivery – Mike R.", items: "Margherita x2, Garlic Bread", total: "$44", status: "Preparing", time: "12m" },
  { id: "#1080", customer: "Table 9", items: "Spaghetti Bolognese, Tiramisu", total: "$52", status: "Ready", time: "18m" },
];

const posOptions = [
  { name: "Square", logo: "■", connected: true },
  { name: "Toast", logo: "T", connected: false },
  { name: "Clover", logo: "♣", connected: false },
  { name: "Lightspeed", logo: "⚡", connected: false },
];

export function RestaurantHub() {
  const [tab, setTab] = useState<Tab>("menu");

  return (
    <DashboardLayout>
      <TopBar
        title="Ordering & Menus"
        subtitle="Native ordering engine · Zero third-party commission"
        action={{ label: "+ New Order" }}
      />

      <div className="p-6 space-y-5">
        {/* Tab Bar */}
        <div className="flex items-center gap-1 bg-card dark:bg-[#111E33] rounded-xl p-1 w-fit border border-border dark:border-white/8 flex-wrap">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all",
                tab === t.id
                  ? "bg-[#0078D7] text-white shadow-[0_2px_6px_rgba(0,120,215,0.3)]"
                  : "text-muted-foreground hover:text-foreground dark:text-[#EEF1FA] hover:bg-muted/60 dark:bg-white/5"
              )}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* Live Orders */}
          {tab === "orders" && (
            <motion.div key="orders" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="grid md:grid-cols-3 gap-4">
                {["New", "Preparing", "Ready"].map((status) => (
                  <div key={status} className="bg-card dark:bg-[#111E33] rounded-xl border border-border dark:border-white/8">
                    <div className={cn(
                      "px-4 py-3 border-b border-border dark:border-white/8 flex items-center justify-between",
                    )}>
                      <div className="flex items-center gap-2">
                        <div className={cn("w-2 h-2 rounded-full", {
                          "bg-[#0078D7]": status === "New",
                          "bg-yellow-400": status === "Preparing",
                          "bg-[#22C55E]": status === "Ready",
                        })} />
                        <span className="text-xs font-bold text-foreground dark:text-[#EEF1FA]">{status}</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground">
                        {liveOrders.filter((o) => o.status === status).length} order{liveOrders.filter((o) => o.status === status).length !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="p-3 space-y-2.5">
                      {liveOrders
                        .filter((o) => o.status === status)
                        .map((order) => (
                          <div key={order.id} className="bg-muted/40 dark:bg-white/3 rounded-lg p-3 border border-border dark:border-white/5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-foreground dark:text-[#EEF1FA]">{order.id}</span>
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <Clock className="w-3 h-3" /> {order.time}
                              </div>
                            </div>
                            <p className="text-[10px] font-semibold text-muted-foreground mb-1">{order.customer}</p>
                            <p className="text-[10px] text-muted-foreground mb-2">{order.items}</p>
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#22C55E]">{order.total}</span>
                              <button className="text-[10px] font-bold bg-[#0078D7]/20 text-[#0078D7] px-2 py-1 rounded hover:bg-[#0078D7]/30 transition-colors">
                                {status === "New" ? "Accept" : status === "Preparing" ? "Mark Ready" : "Complete"}
                              </button>
                            </div>
                          </div>
                        ))}
                      {liveOrders.filter((o) => o.status === status).length === 0 && (
                        <p className="text-[10px] text-center text-muted-foreground py-3">No orders</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Menu & Google */}
          {tab === "menu" && (
            <motion.div key="menu" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <RestaurantMenuWorkspace />
            </motion.div>
          )}

          {/* POS Integration */}
          {tab === "pos" && (
            <motion.div key="pos" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {posOptions.map((pos) => (
                  <div key={pos.name} className={cn("bg-card dark:bg-[#111E33] rounded-xl p-5 border transition-all", pos.connected ? "border-[#22C55E]/30" : "border-border dark:border-white/8")}>
                    <div className="text-3xl mb-3 font-bold text-foreground dark:text-[#EEF1FA]">{pos.logo}</div>
                    <h4 className="text-sm font-bold text-foreground dark:text-[#EEF1FA] mb-1">{pos.name}</h4>
                    {pos.connected ? (
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#22C55E] mb-3">
                        <CheckCircle2 className="w-3 h-3" /> Connected
                      </div>
                    ) : (
                      <div className="text-[10px] text-muted-foreground mb-3">Not connected</div>
                    )}
                    <button className={cn(
                      "w-full text-xs font-bold py-2 rounded-lg transition-colors",
                      pos.connected
                        ? "bg-muted/60 dark:bg-white/5 border border-border dark:border-white/10 text-muted-foreground hover:bg-muted dark:bg-white/10"
                        : "bg-[#0078D7] text-white hover:bg-[#00447A]"
                    )}>
                      {pos.connected ? "Manage" : "Connect"}
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Notifications */}
          {tab === "notifications" && (
            <motion.div key="notifications" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="bg-card dark:bg-[#111E33] rounded-xl p-5 border border-border dark:border-white/8 space-y-4">
                <h3 className="text-sm font-bold text-foreground dark:text-[#EEF1FA]">Order Routing & Alerts</h3>
                {[
                  { label: "New order received", sub: "Notify kitchen printer + tablet", enabled: true },
                  { label: "Order ready for pickup", sub: "SMS customer automatically", enabled: true },
                  { label: "Daily revenue summary", sub: "Email report at 11pm", enabled: false },
                  { label: "Low stock alert", sub: "When menu item runs out", enabled: true },
                ].map(({ label, sub, enabled }) => (
                  <div key={label} className="flex items-center justify-between py-3 border-b border-border dark:border-white/8 last:border-b-0">
                    <div>
                      <div className="text-xs font-semibold text-foreground dark:text-[#EEF1FA]">{label}</div>
                      <div className="text-[10px] text-muted-foreground">{sub}</div>
                    </div>
                    <div className={cn("w-11 h-6 rounded-full relative transition-colors cursor-pointer", enabled ? "bg-[#22C55E]" : "bg-white/20")}>
                      <div className={cn("absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform", enabled ? "translate-x-5" : "translate-x-0.5")} />
                    </div>
                  </div>
                ))}
                <div className="pt-2 flex items-center gap-3">
                  <DollarSign className="w-4 h-4 text-[#22C55E]" />
                  <span className="text-xs text-muted-foreground">Revenue this week: <strong className="text-[#22C55E]">$14,820</strong></span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </DashboardLayout>
  );
}
