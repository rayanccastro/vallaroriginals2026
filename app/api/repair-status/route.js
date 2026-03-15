import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export async function GET(req){
 const {searchParams}=new URL(req.url);
 const id=searchParams.get("customerId");
 const r= await sql`
 select coalesce(sum(qty),0) total
 from repair_history
 where customer_id=${id}
 and created_at>=now()-interval '24 hours'`;
 return NextResponse.json({repairLast24h:r[0].total});
}