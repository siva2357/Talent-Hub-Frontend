import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { BaseService } from './base.service';
import { Observable } from 'rxjs';
import { UploadBucket, UploadSection } from '../enums/upload.enum';
import { environment } from '../../../environments/environment';

export interface UploadResponse {
  success: boolean;
  message: string;
  url: string;
}

export type RagFaqRole = 'client' | 'freelancer' | 'public';

export interface RagDocumentItem {
  document_id: string;
  app_code: string;
  role: RagFaqRole;
  scope: RagFaqRole;
  title: string;
  source_type: string;
  document_url: string;
  source_url: string;
  file_size?: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface RagDocumentUploadResponse {
  success: boolean;
  message: string;
  data: RagDocumentItem;
}

export interface RagDocumentsListResponse {
  success: boolean;
  message: string;
  data: {
    app_code: string;
    documents: RagDocumentItem[];
  };
}

@Injectable({
  providedIn: 'root'
})
export class FileService extends BaseService {
  private readonly UPLOAD_API = `${environment.apiGatewayUrl}/uploads/upload`;
  private readonly RAG_DOCUMENTS_API = `${environment.apiGatewayUrl}/v1/rag/documents`;

  /**
   * Uploads a file to the specified bucket and section.
   * @param file The file to upload
   * @param bucketKey The bucket enum value
   * @param section The section enum value
   * @param subfolder Optional subfolder for organization
   * @param replace Whether to replace existing files in that folder
   */
  uploadFile(
    file: File, 
    bucketKey: UploadBucket, 
    section: UploadSection, 
    subfolder: string = '', 
    replace: boolean = false
  ): Observable<UploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('bucketKey', bucketKey);
    formData.append('section', section);
    formData.append('subfolder', subfolder);
    formData.append('replace', replace.toString());

    return this.post<UploadResponse>(this.UPLOAD_API, formData);
  }

  /**
   * Dedicated uploader for Chatbot RAG FAQ documents (backend auto-assigns application code).
   */
  uploadRagDocument(
    file: File,
    role: RagFaqRole,
    bucketKey: UploadBucket = UploadBucket.AdminCollection,
    section: UploadSection = UploadSection.Documents
  ): Observable<RagDocumentUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('role', role);
    formData.append('bucketKey', bucketKey);
    formData.append('section', section);

    return this.post<RagDocumentUploadResponse>(`${this.RAG_DOCUMENTS_API}/upload`, formData);
  }

  /**
   * Fetches uploaded RAG documents (backend auto-resolves application code).
   */
  getRagDocuments(role?: RagFaqRole): Observable<RagDocumentsListResponse> {
    let params = new HttpParams();
    if (role) {
      params = params.set('role', role);
    }
    return this.get<RagDocumentsListResponse>(this.RAG_DOCUMENTS_API, params);
  }

  /**
   * Deletes an uploaded RAG FAQ document from storage and database.
   */
  deleteRagDocument(documentId: string): Observable<{ success: boolean; message: string }> {
    return this.delete<{ success: boolean; message: string }>(`${this.RAG_DOCUMENTS_API}/${encodeURIComponent(documentId)}`);
  }
}
