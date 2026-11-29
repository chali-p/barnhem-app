import {
  formatSupabaseError,
  getSupabaseConfigErrorMessage,
  isSupabaseConfigured,
  supabase,
  SUPABASE_STORAGE_BUCKET,
} from '../supabase';

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; mimeType: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URL');
  }
  const mimeType = match[1] || 'image/jpeg';
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  return {
    blob: new Blob([bytes], { type: mimeType }),
    ext,
    mimeType,
  };
}

export interface SupabaseUploadResult {
  publicUrl: string;
  uploadedToStorage: boolean;
  error?: string;
}

export async function uploadImageToSupabaseStorage(
  imageDataUrl: string,
  folder: 'receipts' | 'checkins' | 'lost_found',
  fileNamePrefix: string
): Promise<SupabaseUploadResult> {
  if (!imageDataUrl) {
    return { publicUrl: '', uploadedToStorage: false, error: 'ไม่มีข้อมูลรูปภาพ' };
  }
  if (/^https?:\/\//i.test(imageDataUrl)) {
    return { publicUrl: imageDataUrl, uploadedToStorage: true };
  }
  if (!isSupabaseConfigured() || !supabase) {
    return {
      publicUrl: imageDataUrl,
      uploadedToStorage: false,
      error: getSupabaseConfigErrorMessage('th'),
    };
  }

  const targetBucket = SUPABASE_STORAGE_BUCKET || 'project_new_media';

  try {
    const { blob, ext, mimeType } = dataUrlToBlob(imageDataUrl);
    const safePrefix = fileNamePrefix.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'img';
    const objectPath = `${folder}/${safePrefix}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 7)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(targetBucket)
      .upload(objectPath, blob, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      return {
        publicUrl: imageDataUrl,
        uploadedToStorage: false,
        error: `อัปโหลดรูปเข้า Bucket "${targetBucket}" ไม่สำเร็จ (สำรองเป็นไฟล์บีบอัดในฐานข้อมูลแทน): ${formatSupabaseError(
          uploadError
        )}`,
      };
    }

    const { data: urlData } = supabase.storage
      .from(targetBucket)
      .getPublicUrl(objectPath);

    if (!urlData?.publicUrl) {
      return {
        publicUrl: imageDataUrl,
        uploadedToStorage: false,
        error: `ไม่พบ Public URL จาก Bucket "${targetBucket}"`,
      };
    }

    return {
      publicUrl: urlData.publicUrl,
      uploadedToStorage: true,
    };
  } catch (err) {
    return {
      publicUrl: imageDataUrl,
      uploadedToStorage: false,
      error: `อัปโหลดรูปภาพเข้า Supabase Storage ไม่สำเร็จ: ${formatSupabaseError(err)}`,
    };
  }
}
