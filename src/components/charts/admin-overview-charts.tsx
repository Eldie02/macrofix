"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface DailyRevenuePoint {
  date: string;
  cash: number;
  gcash: number;
  total: number;
}

export interface PipelinePoint {
  stage: string;
  count: number;
}

export interface ModePoint {
  name: string;
  value: number;
}

const PIE_COLORS = ["#24C8F5", "#B7FF2A"];
const BAR_COLORS = ["#F59E0B", "#24C8F5", "#B7FF2A", "#F87171"];

export function AdminOverviewCharts({
  revenueData,
  pipelineData,
  modeData,
}: {
  revenueData: DailyRevenuePoint[];
  pipelineData: PipelinePoint[];
  modeData: ModePoint[];
}) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Revenue Trend Graph */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Verified Revenue Trend (Cash vs GCash — PHP)</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {revenueData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-[#A3B1C2]">
              No verified payments yet. Revenue graph populates automatically as Cash &amp; GCash payments are verified.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData}>
                <defs>
                  <linearGradient id="limeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B7FF2A" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#B7FF2A" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="cyanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#24C8F5" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#24C8F5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E3448" />
                <XAxis dataKey="date" stroke="#A3B1C2" fontSize={11} />
                <YAxis stroke="#A3B1C2" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101F2D",
                    border: "1px solid rgba(163,177,194,0.25)",
                    borderRadius: "10px",
                    color: "#F5F8FC",
                  }}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="cash"
                  name="Cash (PHP)"
                  stroke="#B7FF2A"
                  strokeWidth={2}
                  fill="url(#limeGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="gcash"
                  name="GCash (PHP)"
                  stroke="#24C8F5"
                  strokeWidth={2}
                  fill="url(#cyanGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Appointment Mode Donut */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Walk-In vs Home Service</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {modeData.every((m) => m.value === 0) ? (
            <div className="flex h-full items-center justify-center text-sm text-[#A3B1C2]">
              No appointments booked yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={modeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={4}
                >
                  {modeData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101F2D",
                    border: "1px solid rgba(163,177,194,0.25)",
                    borderRadius: "10px",
                    color: "#F5F8FC",
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Appointment Pipeline Bar Chart */}
      <Card className="lg:col-span-12">
        <CardHeader>
          <CardTitle>Appointment &amp; Repair Pipeline Overview</CardTitle>
        </CardHeader>
        <CardContent className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pipelineData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E3448" />
              <XAxis dataKey="stage" stroke="#A3B1C2" fontSize={12} />
              <YAxis allowDecimals={false} stroke="#A3B1C2" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#101F2D",
                  border: "1px solid rgba(163,177,194,0.25)",
                  borderRadius: "10px",
                  color: "#F5F8FC",
                }}
              />
              <Bar dataKey="count" name="Appointments" radius={[6, 6, 0, 0]}>
                {pipelineData.map((_, idx) => (
                  <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
