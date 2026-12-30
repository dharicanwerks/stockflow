import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiError } from './models';

/** Thin promise-based wrapper around HttpClient for the StockFlow API. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  get<T>(path: string, query: Record<string, string | number | boolean | null | undefined> = {}): Promise<T> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== null && v !== undefined && v !== '') params = params.set(k, String(v));
    }
    return firstValueFrom(this.http.get<T>(this.base + path, { params }));
  }
  post<T>(path: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(this.base + path, body));
  }
  put<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>(this.base + path, body));
  }
  delete(path: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(this.base + path));
  }
}

/** Turns any HTTP failure into a readable message plus per-field errors. */
export function readError(err: unknown): { message: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return { message: 'Cannot reach the server. Please check your connection.', fields };
    const body = err.error as ApiError | null;
    if (Array.isArray(body?.details)) for (const d of body!.details) fields[d.field] = d.message;
    return { message: body?.message || `Request failed (${err.status})`, fields };
  }
  return { message: 'Something went wrong', fields };
}
