import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export async function GET(){
 const rows = await sql`select * from sales order by created_at desc`;
 return NextResponse.json(rows);
}

export async function POST(req){
 const b = await req.json();
 const ins = await sql`
 insert into sales(customer_name,customer_id,mechanic_name,mechanic_id,items,total)
 values(${b.customerName},${b.customerId},${b.mechanicName},${b.mechanicId},${JSON.stringify(b.items)},${b.total})
 returning *`;
 return NextResponse.json(ins[0]);
}