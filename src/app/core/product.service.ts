import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE_URL } from './api.config';
import { PageResponse, Product, ProductPayload, ProductQuery } from './api.models';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly baseUrl = `${API_BASE_URL}/api/v1/products`;

  constructor(private readonly http: HttpClient) {}

  getProducts(query: ProductQuery): Observable<PageResponse<Product>> {
    const hasFilters = Boolean(query.name || query.category || query.minPrice || query.maxPrice);
    const url = hasFilters ? `${this.baseUrl}/filter` : this.baseUrl;

    return this.http.get<PageResponse<Product>>(url, {
      params: this.toParams(query),
    });
  }

  createProduct(payload: ProductPayload): Observable<Product> {
    return this.http.post<Product>(this.baseUrl, payload);
  }

  updateProduct(id: number, payload: ProductPayload): Observable<Product> {
    return this.http.put<Product>(`${this.baseUrl}/${id}`, payload);
  }

  deleteProduct(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.baseUrl}/${id}`);
  }

  private toParams(query: ProductQuery): HttpParams {
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return params;
  }
}
