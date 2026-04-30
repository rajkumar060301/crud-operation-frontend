import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

import { AuthService } from '../../core/auth.service';
import { PageResponse, Product, ProductPayload } from '../../core/api.models';
import { ProductService } from '../../core/product.service';

const EMPTY_PAGE: PageResponse<Product> = {
  content: [],
  totalPages: 0,
  totalElements: 0,
  last: true,
  size: 10,
  number: 0,
  first: true,
  numberOfElements: 0,
  empty: true,
};

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly productService = inject(ProductService);

  protected readonly page = signal<PageResponse<Product>>(EMPTY_PAGE);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly deletingId = signal<number | null>(null);
  protected readonly selectedProductId = signal<number | null>(null);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly totalStock = computed(() =>
    this.page().content.reduce((total, product) => total + product.quantity, 0),
  );
  protected readonly totalValue = computed(() =>
    this.page().content.reduce((total, product) => total + product.quantity * product.price, 0),
  );
  protected readonly formTitle = computed(() =>
    this.selectedProductId() ? 'Update product' : 'Create product',
  );

  protected readonly filterForm = this.fb.group({
    name: [''],
    category: [''],
    minPrice: [null as number | null],
    maxPrice: [null as number | null],
    size: [10, [Validators.required, Validators.min(1)]],
    sortBy: ['id'],
    direction: ['ASC' as 'ASC' | 'DESC'],
  });

  protected readonly productForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    description: ['', [Validators.required, Validators.minLength(3)]],
    price: [0, [Validators.required, Validators.min(0)]],
    category: ['', [Validators.required, Validators.minLength(2)]],
    quantity: [0, [Validators.required, Validators.min(0)]],
  });

  ngOnInit(): void {
    this.loadProducts();
  }

  protected loadProducts(pageNumber = this.page().number): void {
    this.loading.set(true);
    this.error.set('');

    const filters = this.filterForm.getRawValue();
    this.productService
      .getProducts({
        name: filters.name?.trim() || undefined,
        category: filters.category?.trim() || undefined,
        minPrice: this.numberOrNull(filters.minPrice),
        maxPrice: this.numberOrNull(filters.maxPrice),
        page: pageNumber,
        size: Number(filters.size || 10),
        sortBy: filters.sortBy || 'id',
        direction: filters.direction || 'ASC',
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (page) => this.page.set(page),
        error: (error: unknown) => this.error.set(this.messageFor(error, 'Unable to load products.')),
      });
  }

  protected search(): void {
    this.loadProducts(0);
  }

  protected clearFilters(): void {
    this.filterForm.reset({
      name: '',
      category: '',
      minPrice: null,
      maxPrice: null,
      size: 10,
      sortBy: 'id',
      direction: 'ASC',
    });
    this.loadProducts(0);
  }

  protected saveProduct(): void {
    this.productForm.markAllAsTouched();
    this.notice.set('');
    this.error.set('');

    if (this.productForm.invalid) {
      return;
    }

    const selectedId = this.selectedProductId();
    const payload = this.productPayload();
    const request = selectedId
      ? this.productService.updateProduct(selectedId, payload)
      : this.productService.createProduct(payload);

    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (product) => {
        this.notice.set(`${product.name} ${selectedId ? 'updated' : 'created'} successfully.`);
        this.resetProductForm();
        this.loadProducts(selectedId ? this.page().number : 0);
      },
      error: (error: unknown) => this.error.set(this.messageFor(error, 'Unable to save product.')),
    });
  }

  protected editProduct(product: Product): void {
    this.selectedProductId.set(product.id);
    this.productForm.setValue({
      name: product.name,
      description: product.description,
      price: product.price,
      category: product.category,
      quantity: product.quantity,
    });
    this.notice.set('');
  }

  protected deleteProduct(product: Product): void {
    if (!confirm(`Delete ${product.name}?`)) {
      return;
    }

    this.deletingId.set(product.id);
    this.error.set('');
    this.productService
      .deleteProduct(product.id)
      .pipe(finalize(() => this.deletingId.set(null)))
      .subscribe({
        next: () => {
          this.notice.set(`${product.name} deleted successfully.`);
          const nextPage = this.page().content.length === 1 ? Math.max(this.page().number - 1, 0) : this.page().number;
          this.loadProducts(nextPage);
        },
        error: (error: unknown) => this.error.set(this.messageFor(error, 'Unable to delete product.')),
      });
  }

  protected resetProductForm(): void {
    this.selectedProductId.set(null);
    this.productForm.reset({
      name: '',
      description: '',
      price: 0,
      category: '',
      quantity: 0,
    });
  }

  protected logout(): void {
    this.authService.logout();
  }

  protected previousPage(): void {
    if (!this.page().first) {
      this.loadProducts(this.page().number - 1);
    }
  }

  protected nextPage(): void {
    if (!this.page().last) {
      this.loadProducts(this.page().number + 1);
    }
  }

  private productPayload(): ProductPayload {
    const value = this.productForm.getRawValue();

    return {
      name: value.name.trim(),
      description: value.description.trim(),
      price: Number(value.price),
      category: value.category.trim(),
      quantity: Number(value.quantity),
    };
  }

  private numberOrNull(value: number | null | undefined): number | null {
    if (value === null || value === undefined || value === ('' as unknown)) {
      return null;
    }

    return Number(value);
  }

  private messageFor(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Cannot reach the API. Start the backend on http://localhost:8080.';
    }

    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.authService.logout();
      return 'Session expired. Please sign in again.';
    }

    if (error instanceof HttpErrorResponse && error.status === 400) {
      return 'The API rejected the request. Please check required fields and values.';
    }

    return fallback;
  }
}
