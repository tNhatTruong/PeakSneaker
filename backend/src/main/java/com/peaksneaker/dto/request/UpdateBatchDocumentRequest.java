package com.peaksneaker.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateBatchDocumentRequest {
    private String supplierName;
    private String poNumber;
    private String invoiceNumber;
    private String paymentStatus;
}
