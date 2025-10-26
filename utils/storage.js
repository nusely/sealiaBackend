import { supabase } from '../config/supabase.js'

/**
 * Upload a file to Supabase Storage
 * @param {Buffer} fileBuffer - The file buffer
 * @param {string} fileName - The file name/path
 * @param {string} contentType - The content type (e.g., 'image/jpeg')
 * @returns {Promise<string>} The public URL of the uploaded file
 */
export async function uploadFile(fileBuffer, fileName, contentType) {
  try {
    const { data, error } = await supabase.instance.storage
      .from('sealia-files')
      .upload(fileName, fileBuffer, {
        contentType: contentType,
        upsert: true
      })
    
    if (error) {
      console.error('Error uploading file:', error)
      throw error
    }
    
    // Get public URL
    const { data: urlData } = supabase.instance.storage
      .from('sealia-files')
      .getPublicUrl(fileName)
    
    return urlData.publicUrl
  } catch (error) {
    console.error('File upload error:', error)
    throw error
  }
}

/**
 * Delete a file from Supabase Storage
 * @param {string} fileName - The file name/path to delete
 */
export async function deleteFile(fileName) {
  try {
    const { error } = await supabase.instance.storage
      .from('sealia-files')
      .remove([fileName])
    
    if (error) {
      console.error('Error deleting file:', error)
      throw error
    }
  } catch (error) {
    console.error('File deletion error:', error)
    throw error
  }
}
