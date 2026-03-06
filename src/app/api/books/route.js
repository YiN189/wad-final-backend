import corsHeaders from "@/lib/cors";
import { getClientPromise } from "@/lib/mongodb";
import { verifyAuth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

export async function OPTIONS(req) {
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET(req) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, {
      status: 401,
      headers: corsHeaders
    });
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");

    const { searchParams } = new URL(req.url);
    const title = searchParams.get("title");
    const author = searchParams.get("author");

    let filter = {};

    // Normal users cannot see deleted books
    if (user.role !== "ADMIN") {
      filter.status = { $ne: "DELETED" };
    }

    if (title) {
      filter.title = { $regex: title, $options: "i" };
    }
    if (author) {
      filter.author = { $regex: author, $options: "i" };
    }

    const books = await db.collection("books").find(filter).toArray();
    return NextResponse.json(books, {
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}

export async function POST(req) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, {
      status: 401,
      headers: corsHeaders
    });
  }

  if (user.role !== "ADMIN") {
    return NextResponse.json({ message: "Forbidden" }, {
      status: 403,
      headers: corsHeaders
    });
  }

  try {
    const data = await req.json();
    const { title, author, quantity, location } = data;

    if (!title || !author) {
      return NextResponse.json({ message: "Missing required fields" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const client = await getClientPromise();
    const db = client.db("library");

    const result = await db.collection("books").insertOne({
      title,
      author,
      quantity: quantity || 0,
      location: location || "",
      status: "ACTIVE",
      createdAt: new Date()
    });

    return NextResponse.json({
      id: result.insertedId,
      message: "Book created successfully"
    }, {
      status: 201,
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}
