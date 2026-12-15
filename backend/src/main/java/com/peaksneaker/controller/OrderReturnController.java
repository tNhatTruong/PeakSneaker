package com.peaksneaker.controller;

import com.peaksneaker.dto.request.OrderReturnRequest;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.OrderReturnResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.security.UserDetailsImpl;
import com.peaksneaker.service.OrderReturnService;
import com.peaksneaker.service.cloudservice.CloudinaryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/v1/orders/returns")
@RequiredArgsConstructor
public class OrderReturnController {

    private final OrderReturnService orderReturnService;
    private final CloudinaryService cloudinaryService;

    // SD-09.11. POST /api/v1/orders/returns/evidence-images
    @PostMapping("/evidence-images")
    public ResponseEntity<ApiResponse<String>> uploadEvidenceImage(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @RequestParam("file") MultipartFile file) throws IOException {
        if (userDetails == null) {
            return ResponseEntity.status(401).body(ApiResponse.error("Vui lòng đăng nhập để tải ảnh bằng chứng"));
        }
        // SD-09.12. upload(file)
        String imageName = cloudinaryService.upload(file);
        // SD-09.13. imageUrl
        String url = cloudinaryService.creteImageUrl(imageName);
        // SD-09.14. 200 imageUrl
        return ResponseEntity.ok(ApiResponse.success("Tải ảnh bằng chứng thành công", url));
    }

    // SD-09.17. POST /api/v1/orders/returns
    @PostMapping
    public ResponseEntity<ApiResponse<OrderReturnResponse>> createReturnRequest(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody OrderReturnRequest request) {
        // SD-09.18. createReturnRequest(userId, request)
        OrderReturnResponse response = orderReturnService.createReturnRequest(userDetails.getId(), request);
        // SD-09.24. 201 Created
        return ResponseEntity.ok(ApiResponse.success("Yêu cầu đổi/trả đơn hàng đã được gửi thành công!", response));
    }

    // SD-09.2. GET /api/v1/orders/returns
    @GetMapping
    public ResponseEntity<ApiResponse<List<OrderReturnResponse>>> getUserReturns(
            @AuthenticationPrincipal UserDetailsImpl userDetails) {
        // SD-09.3. getUserReturns(userId)
        List<OrderReturnResponse> list = orderReturnService.getUserReturns(userDetails.getId());
        // SD-09.7. 200 OK
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách yêu cầu đổi trả thành công", list));
    }

    @GetMapping("/paginated")
    public ResponseEntity<ApiResponse<PaginatedResponse<OrderReturnResponse>>> getUserReturnsPaginated(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Page<OrderReturnResponse> pageResult = orderReturnService.getUserReturnsPaginated(
                userDetails.getId(), PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")));
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách đổi trả thành công", PaginatedResponse.from(pageResult)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OrderReturnResponse>> getReturnDetail(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        OrderReturnResponse response = orderReturnService.getReturnById(id);
        if (!response.getUserId().equals(userDetails.getId())) {
            return ResponseEntity.status(403).body(ApiResponse.error("Bạn không có quyền truy cập yêu cầu này"));
        }
        return ResponseEntity.ok(ApiResponse.success(response));
    }
}
