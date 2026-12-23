import { db } from "./firebase";
import { collection, doc, onSnapshot, setDoc, deleteDoc, getDoc, getDocs, runTransaction } from "firebase/firestore";
import { Fabric } from "../types";
import { reportFabricSubscriptionFailure } from "../utils/fabricCatalogueNotice";
import {
  executeFabricCodeTransaction,
  normalizeFabricCode,
  validateFabricCode,
} from "../utils/fabricCatalogueCode";
import { ImageService } from "./imageService";

const FABRICS_COLLECTION = "fabrics";

function sanitizeForFirestore(val: any): any {
  if (val === undefined) {
    return null;
  }
  if (val === null) {
    return null;
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeForFirestore);
  }
  if (typeof val === "object") {
    const res: any = {};
    for (const key of Object.keys(val)) {
      const sanitized = sanitizeForFirestore(val[key]);
      if (sanitized !== undefined) {
        res[key] = sanitized;
      }
    }
    return res;
  }
  return val;
}

export const FabricService = {
  // Subscribe to real-time changes
  subscribeToFabrics: (
    callback: (fabrics: Fabric[]) => void,
    onError?: (error: unknown) => void,
  ) => {
    return onSnapshot(collection(db, FABRICS_COLLECTION), (snapshot) => {
      const fabrics = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Fabric));
      callback(fabrics);
    }, (error) => {
      reportFabricSubscriptionFailure(error, onError);
    });
  },

  // Add or Update Fabric
  saveFabric: async (
    fabric: Fabric,
    isNewRecord: boolean = false,
    options?: { previousDocId?: string },
  ) => {
    console.log("[FabricService.saveFabric] Start. fabric:", fabric, "isNewRecord:", isNewRecord);
    try {
      const normalizedCode = normalizeFabricCode(fabric.code);
      const formatCheck = validateFabricCode(normalizedCode, []);
      if (!formatCheck.valid) {
        throw new Error(formatCheck.error || "Invalid fabric code.");
      }

      const previousDocId =
        options?.previousDocId?.trim() || fabric.id?.trim() || normalizedCode;
      const isRename = !isNewRecord && previousDocId !== normalizedCode;

      const docRef = doc(db, FABRICS_COLLECTION, previousDocId);
      console.log("[FabricService.saveFabric] Checking old snapshot for docId:", docRef.id);
      const oldSnap = await getDoc(docRef);
      const oldData = oldSnap.exists() ? (oldSnap.data() as Fabric) : null;
      console.log("[FabricService.saveFabric] oldData exists?", !!oldData);

      let finalImageUrl = fabric.image;

      // Check if image is a base64 string (meaning it was newly uploaded via compressImage)
      if (fabric.image && ImageService.isBase64Image(fabric.image)) {
        console.log("[FabricService.saveFabric] Image is base64, uploading...");
        const uploadedUrl = await ImageService.uploadImageIfBase64(
          fabric.image,
          "fabrics",
          normalizedCode,
        );
        finalImageUrl = uploadedUrl || finalImageUrl;
        console.log("[FabricService.saveFabric] Image uploaded. new URL:", finalImageUrl);

        // Delete old image only if it was actually replaced by a new upload
        if (oldData && oldData.image && oldData.image.includes("firebasestorage.googleapis.com")) {
          console.log("[FabricService.saveFabric] Deleting old image:", oldData.image);
          await ImageService.deleteImageFromStorage(oldData.image);
        }
      }

      const fabricToSave: Fabric = {
        ...fabric,
        id: normalizedCode,
        code: normalizedCode,
        image: finalImageUrl,
        updatedAt: new Date().toISOString(),
        createdAt: fabric.createdAt || new Date().toISOString(),
      };

      console.log("[FabricService.saveFabric] Sanitizing fabricToSave");
      const sanitizedFabric = sanitizeForFirestore(fabricToSave);

      if (isNewRecord || isRename) {
        // Pre-check case-insensitive duplicates across existing docs
        const existingDocs = await getDocs(collection(db, FABRICS_COLLECTION));
        const existingFabrics = existingDocs.docs.map(
          (d) =>
            ({
              id: d.id,
              ...(d.data() as Partial<Fabric>),
            }) as Pick<Fabric, "id" | "code">,
        );
        const dupCheck = validateFabricCode(normalizedCode, existingFabrics, {
          excludeDocId: isNewRecord ? null : previousDocId,
        });
        if (!dupCheck.valid) {
          throw new Error(
            dupCheck.error || `Fabric code "${normalizedCode}" already exists.`,
          );
        }

        await runTransaction(db, async (transaction) => {
          const seqRef = doc(db, "settings", "fabricSequence");
          await executeFabricCodeTransaction(
            {
              getFabricExists: async (docId) =>
                (await transaction.get(doc(db, FABRICS_COLLECTION, docId))).exists(),
              getSequenceCurrent: async () => {
                const seqDoc = await transaction.get(seqRef);
                return seqDoc.exists() ? Number(seqDoc.data().current || 0) : 0;
              },
              setFabric: (docId, data) => {
                transaction.set(doc(db, FABRICS_COLLECTION, docId), data);
              },
              deleteFabric: (docId) => {
                transaction.delete(doc(db, FABRICS_COLLECTION, docId));
              },
              setSequenceCurrent: (nextCurrent) => {
                transaction.set(seqRef, { current: nextCurrent }, { merge: true });
              },
            },
            {
              isNewRecord,
              previousDocId,
              targetCode: normalizedCode,
              sanitizedFabric,
            },
          );
        });
        return sanitizedFabric;
      } else {
        console.log("[FabricService.saveFabric] Writing to Firestore:", sanitizedFabric);
        await setDoc(doc(db, FABRICS_COLLECTION, previousDocId), sanitizedFabric);
        console.log("[FabricService.saveFabric] Firestore write complete");
        return fabricToSave;
      }
    } catch (error) {
      console.error("[FabricService.saveFabric] Error saving fabric:", error);
      throw error;
    }
  },

  // Delete Fabric
  deleteFabric: async (fabric: Fabric) => {
    try {
      // 1. Delete from Firestore
      await deleteDoc(doc(db, FABRICS_COLLECTION, fabric.id || fabric.code));

      // 2. Optionally delete from Storage if it's a firebase storage URL
      if (fabric.image && fabric.image.includes("firebasestorage.googleapis.com")) {
        await ImageService.deleteImageFromStorage(fabric.image);
      }
    } catch (error) {
      console.error("Error deleting fabric:", error);
      throw error;
    }
  }
};
