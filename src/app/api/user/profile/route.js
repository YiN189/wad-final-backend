// REFERENCE: This file is provided as a user profile example.
// Students must implement authentication and role-based logic as required in the exam.
import corsHeaders from "@/lib/cors";
import { getClientPromise } from "@/lib/mongodb";
import { verifyAuth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function OPTIONS(req) {
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET(req) {

  // BUG FIX: Original code referenced `user.email` without verifying JWT first, causing undefined error.
  // Added verifyAuth() to decode JWT and get user info before querying the database.
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({
      message: "Unauthorized"
    }, {
      status: 401,
      headers: corsHeaders
    });
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");
    const email = user.email;
    const profile = await db.collection("users").findOne(
      { email },
      { projection: { password: 0 } }
    );
    return NextResponse.json(profile, {
      headers: corsHeaders
    })
  }
  catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    })
  }
}