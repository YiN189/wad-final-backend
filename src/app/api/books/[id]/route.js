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

export async function GET(req, { params }) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, {
      status: 401,
      headers: corsHeaders
    });
  }

  try {
    const { id } = await params;
    const client = await getClientPromise();
    const db = client.db("library");

    let objectId;
    try {
      objectId = new ObjectId(id);
    } catch (e) {
      return NextResponse.json({ message: "Invalid book ID" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const book = await db.collection("books").findOne({ _id: objectId });

    if (!book) {
      return NextResponse.json({ message: "Book not found" }, {
        status: 404,
        headers: corsHeaders
      });
    }

    // Normal users cannot see deleted books
    if (book.status === "DELETED" && user.role !== "ADMIN") {
      return NextResponse.json({ message: "Book not found" }, {
        status: 404,
        headers: corsHeaders
      });
    }

    return NextResponse.json(book, {
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}

export async function PATCH(req, { params }) {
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
    const { id } = await params;
    const data = await req.json();

    let objectId;
    try {
      objectId = new ObjectId(id);
    } catch (e) {
      return NextResponse.json({ message: "Invalid book ID" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    // Only allow updating specific fields
    const updateFields = {};
    if (data.title !== undefined) updateFields.title = data.title;
    if (data.author !== undefined) updateFields.author = data.author;
    if (data.quantity !== undefined) updateFields.quantity = data.quantity;
    if (data.location !== undefined) updateFields.location = data.location;
    if (data.status !== undefined) updateFields.status = data.status;

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json({ message: "No fields to update" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const client = await getClientPromise();
    const db = client.db("library");

    const result = await db.collection("books").updateOne(
      { _id: objectId },
      { $set: updateFields }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ message: "Book not found" }, {
        status: 404,
        headers: corsHeaders
      });
    }

    return NextResponse.json({ message: "Book updated successfully" }, {
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}

export async function DELETE(req, { params }) {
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
    const { id } = await params;

    let objectId;
    try {
      objectId = new ObjectId(id);
    } catch (e) {
      return NextResponse.json({ message: "Invalid book ID" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const client = await getClientPromise();
    const db = client.db("library");

    // Soft delete - set status to DELETED
    const result = await db.collection("books").updateOne(
      { _id: objectId },
      { $set: { status: "DELETED" } }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ message: "Book not found" }, {
        status: 404,
        headers: corsHeaders
      });
    }

    return NextResponse.json({ message: "Book deleted successfully" }, {
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}
