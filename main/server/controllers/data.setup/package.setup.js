import prisma from "../../config/database.js";

export async function getPackagesController(req, res) {
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const statusFilter = String(req.query.status || "ALL").trim().toUpperCase();

    const [packages, students] = await Promise.all([
      prisma.package.findMany({
        orderBy: [{ isActive: "desc" }, { price: "asc" }],
      }),
      prisma.student.findMany({
        select: { id: true, packageId: true, Total_amount: true, Enrollment_status: true },
      }),
    ]);

    const statsByPkg = new Map();
    for (const s of students) {
      if (!s.packageId) continue;
      const prev = statsByPkg.get(s.packageId) || { enrolledCount: 0, totalBilled: 0 };
      prev.enrolledCount += 1;
      prev.totalBilled += Number(s.Total_amount || 0);
      statsByPkg.set(s.packageId, prev);
    }

    const enrichedAll = packages.map((pkg) => {
      const st = statsByPkg.get(pkg.id) || { enrolledCount: 0, totalBilled: 0 };
      return {
        ...pkg,
        price: Number(pkg.price || 0),
        duration: Number(pkg.duration || 0),
        enrolledCount: st.enrolledCount,
        totalBilled: st.totalBilled,
      };
    });

    const activeCount = enrichedAll.filter((p) => p.isActive !== false).length;
    const totalEnrolled = enrichedAll.reduce((sum, p) => sum + p.enrolledCount, 0);
    const avgPrice =
      enrichedAll.length > 0
        ? Math.round(enrichedAll.reduce((sum, p) => sum + p.price, 0) / enrichedAll.length)
        : 0;

    const filtered = enrichedAll.filter((pkg) => {
      if (statusFilter === "ACTIVE" && pkg.isActive === false) return false;
      if (statusFilter === "INACTIVE" && pkg.isActive !== false) return false;
      if (search && !String(pkg.name || "").toLowerCase().includes(search)) return false;
      return true;
    });

    return res.status(200).json({
      status: true,
      summary: {
        totalPackages: enrichedAll.length,
        activePackages: activeCount,
        inactivePackages: enrichedAll.length - activeCount,
        totalEnrolled,
        avgPrice,
      },
      data: filtered,
    });
  } catch (error) {
    console.error("Error loading packages:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to load packages",
    });
  }
}

export async function savePackageData(req, res) {
  try {
    const { name, price, duration, isActive } = req.body;

    console.log("Incoming Package Data:", req.body);

    // 1. Basic Validation
    if (!name || price === undefined || price === null || !duration) {
      return res.status(400).json({
        success: false,
        message: "All fields (name, price, duration) are required.",
      });
    }

    const cleanName = String(name).trim();
    const parsedPrice = parseFloat(price);
    const parsedDuration = parseInt(duration, 10);

    if (!cleanName || Number.isNaN(parsedPrice) || parsedPrice < 0 || Number.isNaN(parsedDuration) || parsedDuration < 1) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid name, non-negative price, and duration of at least 1 day.",
      });
    }

    // 3. Check if a package with this exact name already exists
    let existingPackage = await prisma.package.findFirst({
      where: {
        name: cleanName,
      },
    });

    let packageRecord;

    if (existingPackage) {
      // 4a. UPDATE existing package
      packageRecord = await prisma.package.update({
        where: { id: existingPackage.id },
        data: {
          price: parsedPrice,
          duration: parsedDuration,
          ...(typeof isActive === "boolean" ? { isActive } : {}),
        },
      });
    } else {
      // 4b. CREATE new package
      packageRecord = await prisma.package.create({
        data: {
          name: cleanName,
          price: parsedPrice,
          duration: parsedDuration,
          isActive: typeof isActive === "boolean" ? isActive : true,
        },
      });
    }

    // 5. Update the setup checklist
    let checkSetUpIsExist = await prisma.setupChecklist.findFirst();

    if (checkSetUpIsExist) {
      await prisma.setupChecklist.update({
        where: { id: checkSetUpIsExist.id },
        data: {
          packageSetup: true,
        },
      });
    }

    // 6. Send success response
    return res.status(200).json({
      success: true,
      message: existingPackage
        ? "Package updated successfully!"
        : "New package added successfully!",
      data: packageRecord,
    });
  } catch (error) {
    console.error("Prisma error saving package data:", error);
    return res.status(500).json({
      success: false,
      message: "An internal server error occurred while saving the package.",
      error: error.message,
    });
  }
}

export async function updatePackageById(req, res) {
  try {
    const { id } = req.params;
    const { name, price, duration, isActive } = req.body || {};

    const existing = await prisma.package.findFirst({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Package not found." });
    }

    const cleanName = name !== undefined ? String(name).trim() : existing.name;
    if (!cleanName) {
      return res.status(400).json({ success: false, message: "Package name cannot be empty." });
    }

    if (cleanName !== existing.name) {
      const dup = await prisma.package.findFirst({
        where: { name: cleanName, NOT: { id } },
      });
      if (dup) {
        return res.status(409).json({
          success: false,
          message: "Another package with this name already exists.",
        });
      }
    }

    const parsedPrice = price !== undefined ? parseFloat(price) : Number(existing.price);
    const parsedDuration = duration !== undefined ? parseInt(duration, 10) : Number(existing.duration);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0 || Number.isNaN(parsedDuration) || parsedDuration < 1) {
      return res.status(400).json({
        success: false,
        message: "Price must be >= 0 and duration must be >= 1 day.",
      });
    }

    const updated = await prisma.package.update({
      where: { id },
      data: {
        name: cleanName,
        price: parsedPrice,
        duration: parsedDuration,
        ...(typeof isActive === "boolean" ? { isActive } : {}),
      },
    });

    return res.status(200).json({
      success: true,
      message: "Package updated successfully!",
      data: updated,
    });
  } catch (error) {
    console.error("Error updating package:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update package",
    });
  }
}

export async function deletePackageById(req, res) {
  try {
    const { id } = req.params;
    const existing = await prisma.package.findFirst({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Package not found." });
    }

    // Preserve student historical package_name while unlinking packageId
    await prisma.student.updateMany({
      where: { packageId: id },
      data: { packageId: null },
    });

    await prisma.package.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: "Package deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting package:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to delete package",
    });
  }
}
