import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export async function DELETE(req,{params}){
 await sql`delete from sales where id=${params.id}`;
 return NextResponse.json({ok:true});
}